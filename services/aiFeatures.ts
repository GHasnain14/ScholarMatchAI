/**
 * The three core AI features, run in the browser with the visitor's Gemini key:
 *  - CV analysis
 *  - ranking real OpenAlex researchers against the CV
 *  - drafting emails / SOPs / letters
 */

import { CvAnalysis } from '../types';
import { generateJson, generateText } from './aiClient';
import { ResearcherCandidate } from './openAlexMatcher';

const MAX_CV_CHARS = 20000;

function trimCv(cv: string): string {
    return (cv || '').slice(0, MAX_CV_CHARS);
}

// ---------- CV analysis ----------

const PROFICIENCY_AREAS = ['Data Analysis', 'Writing', 'Lab / Technical Skills', 'Theory & Math', 'Literature Synthesis', 'Project Execution'];

const cvAnalysisSchema = {
    type: 'OBJECT',
    properties: {
        summary: { type: 'STRING' },
        readinessScore: { type: 'INTEGER' },
        topResearchFields: { type: 'ARRAY', items: { type: 'STRING' } },
        searchTopics: { type: 'ARRAY', items: { type: 'STRING' } },
        suggestedKeywords: { type: 'ARRAY', items: { type: 'STRING' } },
        strengths: { type: 'ARRAY', items: { type: 'STRING' } },
        gaps: { type: 'ARRAY', items: { type: 'STRING' } },
        recommendations: { type: 'ARRAY', items: { type: 'STRING' } },
        researchProficiencies: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    area: { type: 'STRING' },
                    score: { type: 'INTEGER' },
                    benchmarkScore: { type: 'INTEGER' },
                    level: { type: 'STRING' },
                    evidence: { type: 'STRING' },
                    recommendation: { type: 'STRING' },
                },
                required: ['area', 'score', 'benchmarkScore', 'level', 'evidence', 'recommendation'],
            },
        },
    },
    required: ['summary', 'readinessScore', 'topResearchFields', 'searchTopics', 'suggestedKeywords', 'strengths', 'gaps', 'recommendations', 'researchProficiencies'],
};

export interface AiCvAnalysis extends CvAnalysis {
    /** Short, specific phrases used to search OpenAlex for matching researchers. */
    searchTopics?: string[];
}

function clamp(n: unknown, lo: number, hi: number, fallback: number): number {
    const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
    return Math.max(lo, Math.min(hi, v));
}

export async function analyzeCvWithAi(cvText: string): Promise<AiCvAnalysis> {
    const prompt = `You are an experienced graduate admissions reviewer for STEM Master's and PhD programs.
Review the CV below and answer ONLY from what is written in it.

Rules:
- Never invent degrees, grades, test scores, publications or skills that are not in the CV.
- If something important is missing (GPA, English test, publications, thesis), list it under "gaps".
- readinessScore: 0-100, honest. A typical fresh bachelor's graduate with no papers is around 45-60.
- summary: 3-4 plain sentences.
- topResearchFields: 3-5 broad fields that match the CV.
- searchTopics: 3-5 SHORT, specific research phrases (2-4 words each) a professor would use to describe their work, e.g. "fault detection", "model predictive control", "graph neural networks". These are used to search a paper database, so avoid generic words like "research" or "engineering".
- suggestedKeywords: 6-8 keywords from the CV.
- strengths: 3-5 concrete strengths, each citing something in the CV.
- recommendations: 3-4 specific actions to strengthen applications.
- researchProficiencies: exactly these 6 areas: ${PROFICIENCY_AREAS.join(', ')}. score 0-100 based on evidence in the CV, benchmarkScore 70-85 (what strong applicants show), level one of Foundational/Intermediate/Proficient/Advanced/Expert, evidence quoted from the CV (or "No evidence in CV"), one improvement tip.

--- CV ---
${trimCv(cvText)}`;

    const raw = await generateJson<any>(prompt, cvAnalysisSchema, { temperature: 0.2 });
    const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : []);

    return {
        summary: typeof raw?.summary === 'string' ? raw.summary : '',
        readinessScore: clamp(raw?.readinessScore, 0, 100, 50),
        topResearchFields: arr(raw?.topResearchFields),
        searchTopics: arr(raw?.searchTopics),
        suggestedKeywords: arr(raw?.suggestedKeywords),
        strengths: arr(raw?.strengths),
        gaps: arr(raw?.gaps),
        recommendations: arr(raw?.recommendations),
        researchProficiencies: Array.isArray(raw?.researchProficiencies)
            ? raw.researchProficiencies.map((p: any) => ({
                  area: String(p?.area || ''),
                  score: clamp(p?.score, 0, 100, 50),
                  benchmarkScore: clamp(p?.benchmarkScore, 0, 100, 75),
                  level: String(p?.level || 'Intermediate'),
                  evidence: String(p?.evidence || ''),
                  recommendation: String(p?.recommendation || ''),
              }))
            : [],
    };
}

// ---------- Ranking real researchers ----------

const rankingSchema = {
    type: 'OBJECT',
    properties: {
        matches: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    index: { type: 'INTEGER' },
                    score: { type: 'INTEGER' },
                    researchArea: { type: 'STRING' },
                    reason: { type: 'STRING' },
                    keywords: { type: 'ARRAY', items: { type: 'STRING' } },
                },
                required: ['index', 'score', 'researchArea', 'reason', 'keywords'],
            },
        },
    },
    required: ['matches'],
};

export interface RankedMatch {
    candidate: ResearcherCandidate;
    score: number;
    reason: string;
    researchArea: string;
    keywords: string[];
}

export function describeCandidatesForPrompt(candidates: ResearcherCandidate[]): string {
    return candidates
        .map((c, i) => {
            const papers = c.matchingPapers
                .slice(0, 4)
                .map(p => `    - "${p.title}" (${p.year}, ${p.citations} citations)`)
                .join('\n');
            const meta = [c.institution, c.hIndex !== undefined ? `h-index ${c.hIndex}` : '', c.topics.length ? `topics: ${c.topics.join(', ')}` : '']
                .filter(Boolean)
                .join(' | ');
            return `[${i}] ${c.name} — ${meta}\n  Recent papers:\n${papers}`;
        })
        .join('\n\n');
}

/** Ask Gemini how well each real researcher fits the CV. Gemini may only use the papers given. */
export async function rankCandidatesWithAi(cvText: string, candidates: ResearcherCandidate[], feedbackContext?: string): Promise<RankedMatch[]> {
    if (candidates.length === 0) return [];

    const prompt = `You help a student choose PhD/Master's supervisors.
Below is the student's CV and a list of REAL researchers found in the OpenAlex paper database, with their recent papers.

For EVERY researcher, give:
- score: 0-100 fit between the student's documented skills/interests and this researcher's papers. Be strict: 80+ only when the CV clearly overlaps with their papers' methods or topic.
- researchArea: 3-8 words describing what this researcher works on, based ONLY on the papers listed.
- reason: 1-2 plain sentences naming the specific overlap (a skill or project from the CV AND a paper title or topic from the list). If the fit is weak, say so honestly.
- keywords: 3-5 keywords from their papers.

Rules: use only the information given. Do not invent papers, funding, open positions or lab names.
${feedbackContext ? `\nStudent feedback on earlier suggestions (use it to adjust scores):\n${feedbackContext}\n` : ''}
--- STUDENT CV ---
${trimCv(cvText)}

--- RESEARCHERS ---
${describeCandidatesForPrompt(candidates)}`;

    const raw = await generateJson<{ matches?: any[] }>(prompt, rankingSchema, { temperature: 0.2 });
    const out: RankedMatch[] = [];
    const seen = new Set<number>();
    for (const m of raw?.matches || []) {
        const idx = Number(m?.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= candidates.length || seen.has(idx)) continue;
        seen.add(idx);
        out.push({
            candidate: candidates[idx],
            score: clamp(m?.score, 0, 100, 50),
            reason: String(m?.reason || '').trim(),
            researchArea: String(m?.researchArea || '').trim(),
            keywords: Array.isArray(m?.keywords) ? m.keywords.map(String).slice(0, 5) : [],
        });
    }
    // Any researcher the model skipped is still real; keep it with no AI score.
    candidates.forEach((c, i) => {
        if (!seen.has(i)) {
            out.push({ candidate: c, score: 0, reason: 'Not scored by AI.', researchArea: '', keywords: [] });
        }
    });
    return out.sort((a, b) => b.score - a.score);
}

/** Non-AI ranking: real researchers, ordered by how many of their papers matched the search. No score is shown. */
export function rankCandidatesWithoutAi(candidates: ResearcherCandidate[]): RankedMatch[] {
    return candidates.map(c => ({
        candidate: c,
        score: 0,
        reason: `${c.matchingPapers.length} recent paper${c.matchingPapers.length === 1 ? '' : 's'} match your CV topics. Add a Gemini key to get a personal fit score and explanation.`,
        researchArea: '',
        keywords: [],
    }));
}

// ---------- Drafting ----------

export async function draftDocumentWithAi(params: {
    cvText: string;
    positionDetails: string;
    docPrompt: string;
    tone?: string;
    initialDraft?: string;
    feedback?: string;
}): Promise<string> {
    const { cvText, positionDetails, docPrompt, tone, initialDraft, feedback } = params;

    const system = `You write application documents for graduate school applicants.
Hard rules:
- Use ONLY facts found in the CV and the position details. Never invent grades, publications, awards, names or results.
- If a detail is needed but missing (e.g. the professor's name), write a clear placeholder like [Professor's name].
- Plain, specific language. No clichés such as "delve", "tapestry", "testament", "passionate about".
- Output only the document text, no commentary.`;

    const revision = initialDraft
        ? `\n\n--- CURRENT DRAFT ---\n${initialDraft}\n\n--- REQUESTED CHANGES ---\n${feedback || 'Improve clarity and specificity.'}\n\nRewrite the draft applying the requested changes.`
        : '';

    const prompt = `${docPrompt}
${tone ? `Tone: ${tone}.` : ''}

--- CANDIDATE CV ---
${trimCv(cvText)}

--- POSITION / PROFESSOR DETAILS ---
${positionDetails}${revision}`;

    return generateText(prompt, { systemInstruction: system, temperature: 0.6 });
}
