/**
 * End-to-end professor matching: CV -> topics -> real OpenAlex researchers -> AI fit ranking.
 */

import { Scholarship } from '../types';
import { isAiEnabled } from './aiClient';
import { analyzeCvWithAi, rankCandidatesWithAi, rankCandidatesWithoutAi, RankedMatch } from './aiFeatures';
import { candidateToScholarship, discoverResearchers, ResearcherCandidate } from './openAlexMatcher';

export type MatchingStage = 'topics' | 'search' | 'rank' | 'done';

export interface MatchingProgress {
    stage: MatchingStage;
    message: string;
    count?: number;
}

// Research phrases used to find topics when AI is off. Longest phrases first so
// "reinforcement learning" wins over "learning".
const TOPIC_VOCABULARY = [
    'safety instrumented systems', 'model predictive control', 'reinforcement learning', 'graph neural networks',
    'natural language processing', 'large language models', 'computer vision', 'fault detection', 'predictive maintenance',
    'process control', 'control systems', 'industrial automation', 'anomaly detection', 'signal processing',
    'machine learning', 'deep learning', 'robotics', 'autonomous vehicles', 'power systems', 'smart grid',
    'renewable energy', 'battery', 'solar cells', 'wind energy', 'internet of things', 'wireless communication',
    'embedded systems', 'cybersecurity', 'digital twin', 'optimization', 'time series', 'medical imaging',
    'bioinformatics', 'genomics', 'drug discovery', 'molecular dynamics', 'catalysis', 'polymer', 'nanomaterials',
    'quantum computing', 'quantum optics', 'photonics', 'fluid dynamics', 'heat transfer', 'finite element',
    'structural health monitoring', 'structural engineering', 'geotechnical engineering', 'transportation',
    'water resources', 'hydrology', 'climate modeling', 'remote sensing', 'oil and gas', 'reservoir engineering',
    'pipeline', 'corrosion', 'additive manufacturing', 'materials science', 'semiconductor', 'vlsi',
    'human-computer interaction', 'recommender systems', 'federated learning', 'edge computing', 'blockchain',
    'econometrics', 'operations research', 'supply chain',
];

export function extractTopicsHeuristic(cvText: string, max = 5): string[] {
    const lower = (cvText || '').toLowerCase();
    const found: string[] = [];
    const sorted = [...TOPIC_VOCABULARY].sort((a, b) => b.length - a.length);
    for (const phrase of sorted) {
        if (found.length >= max) break;
        if (lower.includes(phrase) && !found.some(f => f.includes(phrase))) found.push(phrase);
    }
    return found;
}

// Remember AI topics per CV so a second search doesn't pay for another analysis.
const topicCache = new Map<string, string[]>();

function cvKey(cv: string): string {
    let h = 0;
    for (let i = 0; i < cv.length; i++) h = (h * 31 + cv.charCodeAt(i)) | 0;
    return `${cv.length}:${h}`;
}

export function rememberTopics(cvText: string, topics: string[] | undefined): void {
    if (topics && topics.length > 0) topicCache.set(cvKey(cvText), topics);
}

async function getTopics(cvText: string): Promise<string[]> {
    const cached = topicCache.get(cvKey(cvText));
    if (cached) return cached;
    if (isAiEnabled()) {
        const analysis = await analyzeCvWithAi(cvText);
        const topics = (analysis.searchTopics && analysis.searchTopics.length > 0 ? analysis.searchTopics : analysis.topResearchFields) || [];
        rememberTopics(cvText, topics);
        if (topics.length > 0) return topics;
    }
    return extractTopicsHeuristic(cvText);
}

export function rankedToScholarships(ranked: RankedMatch[], aiUsed: boolean): Omit<Scholarship, 'id' | 'feedback'>[] {
    return ranked.map(r =>
        candidateToScholarship(r.candidate, {
            score: aiUsed && r.reason !== 'Not scored by AI.' ? r.score : undefined,
            reason: r.reason,
            researchArea: r.researchArea || undefined,
            keywords: r.keywords.length ? r.keywords : undefined,
        })
    );
}

export async function matchProfessors(
    cvText: string,
    targetCountry: string,
    options: { feedbackContext?: string; onProgress?: (p: MatchingProgress) => void; maxResearchers?: number } = {}
): Promise<Omit<Scholarship, 'id' | 'feedback'>[]> {
    const { feedbackContext, onProgress, maxResearchers = 15 } = options;
    const aiOn = isAiEnabled();

    onProgress?.({ stage: 'topics', message: aiOn ? 'Reading your CV with Gemini to find your research topics…' : 'Finding research topics in your CV (AI is off, using keyword matching)…' });
    const topics = await getTopics(cvText);
    onProgress?.({ stage: 'topics', message: topics.length ? `Topics: ${topics.join(', ')}` : 'No topics found.', count: topics.length });

    onProgress?.({ stage: 'search', message: 'Searching recent papers in OpenAlex for researchers on these topics…' });
    const { candidates, papersScanned } = await discoverResearchers({ topics, targetCountry, maxResearchers });
    onProgress?.({
        stage: 'search',
        message: `Scanned ${papersScanned} recent papers and found ${candidates.length} researchers who lead work on your topics.`,
        count: candidates.length,
    });

    if (candidates.length === 0) {
        onProgress?.({ stage: 'done', message: 'No matching researchers found. Try another country or add clearer research topics to your CV.', count: 0 });
        return [];
    }

    let ranked: RankedMatch[];
    if (aiOn) {
        onProgress?.({ stage: 'rank', message: `Asking Gemini to compare your CV with each researcher's papers…` });
        ranked = await rankCandidatesWithAi(cvText, candidates as ResearcherCandidate[], feedbackContext);
    } else {
        ranked = rankCandidatesWithoutAi(candidates);
    }

    const results = rankedToScholarships(ranked, aiOn);
    onProgress?.({ stage: 'done', message: `Done: ${results.length} real researchers${aiOn ? ', ranked by AI fit' : ''}.`, count: results.length });
    return results;
}
