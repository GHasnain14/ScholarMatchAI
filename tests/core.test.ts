import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser stand-ins for Node.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
};

import { setApiKey, generateText, parseJsonLoose, extractText, isAiEnabled, GEMINI_MODELS } from '../services/aiClient';
import {
    aggregateLastAuthors,
    buildSearchQuery,
    buildWorksUrl,
    mergeAuthorDetails,
    discoverResearchers,
    candidateToScholarship,
    OpenAlexWork,
} from '../services/openAlexMatcher';
import { rankCandidatesWithAi } from '../services/aiFeatures';
import { extractTopicsHeuristic, matchProfessors } from '../services/professorMatching';
import { auditFacultyOpportunity } from '../services/qaqcService';

const realFetch = globalThis.fetch;
function mockFetch(handler: (url: string, init?: any) => { status?: number; body: any }) {
    const calls: string[] = [];
    globalThis.fetch = (async (url: any, init?: any) => {
        calls.push(String(url));
        const { status = 200, body } = handler(String(url), init);
        return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
    return calls;
}

beforeEach(() => {
    store.clear();
    globalThis.fetch = realFetch;
});

// ---------- fixtures ----------

const works: OpenAlexWork[] = [
    {
        id: 'https://openalex.org/W1', display_name: 'Fault detection in gas compressors with LSTM', publication_year: 2025, doi: 'https://doi.org/10.1/abc', cited_by_count: 12,
        authorships: [
            { author_position: 'first', author: { id: 'https://openalex.org/A100', display_name: 'Student One' }, institutions: [{ display_name: 'TU Munich', country_code: 'DE' }] },
            { author_position: 'last', author: { id: 'https://openalex.org/A200', display_name: 'Prof. Anna Weber' }, institutions: [{ display_name: 'TU Munich', country_code: 'DE' }] },
        ],
    },
    {
        id: 'https://openalex.org/W2', display_name: 'Predictive maintenance for offshore valves', publication_year: 2024, cited_by_count: 30,
        authorships: [
            { author_position: 'first', author: { id: 'https://openalex.org/A101', display_name: 'Student Two' }, institutions: [{ display_name: 'TU Munich', country_code: 'DE' }] },
            { author_position: 'last', author: { id: 'https://openalex.org/A200', display_name: 'Prof. Anna Weber' }, institutions: [{ display_name: 'TU Munich', country_code: 'DE' }] },
        ],
    },
    {
        id: 'https://openalex.org/W3', display_name: 'Anomaly detection in process plants', publication_year: 2025, cited_by_count: 5,
        authorships: [
            { author_position: 'last', author: { id: 'https://openalex.org/A300', display_name: 'Prof. Jan Novak' }, institutions: [{ display_name: 'RWTH Aachen', country_code: 'DE' }] },
        ],
    },
    {
        id: 'https://openalex.org/W4', display_name: 'Control of wind turbines', publication_year: 2025, cited_by_count: 50,
        authorships: [
            { author_position: 'last', author: { id: 'https://openalex.org/A400', display_name: 'Prof. US Person' }, institutions: [{ display_name: 'MIT', country_code: 'US' }] },
        ],
    },
];

// ---------- OpenAlex helpers ----------

test('aggregateLastAuthors keeps last authors in target country, grouped and ordered by paper count', () => {
    const out = aggregateLastAuthors(works, ['DE']);
    assert.deepEqual(out.map(c => c.authorId), ['A200', 'A300']);
    assert.equal(out[0].matchingPapers.length, 2);
    assert.equal(out[0].matchingPapers[0].year, 2025, 'newest paper first');
    assert.equal(out[0].matchingPapers[0].doi, '10.1/abc', 'doi prefix stripped');
    assert.ok(!out.some(c => c.name === 'Student One'), 'first authors are not treated as PIs');
});

test('aggregateLastAuthors with no country filter includes everyone', () => {
    assert.equal(aggregateLastAuthors(works, []).length, 3);
});

test('buildSearchQuery quotes phrases and joins with OR', () => {
    assert.equal(buildSearchQuery(['fault detection', 'LSTM', 'x']), '"fault detection" OR LSTM');
    assert.equal(buildSearchQuery([]), '');
});

test('buildWorksUrl adds country, date filters and optional OpenAlex key', () => {
    const url = new URL(buildWorksUrl('"fault detection"', ['DE', 'FR'], 2023));
    assert.equal(url.searchParams.get('search'), '"fault detection"');
    assert.match(url.searchParams.get('filter')!, /from_publication_date:2023-01-01/);
    assert.match(url.searchParams.get('filter')!, /institutions\.country_code:de\|fr/);
    assert.equal(url.searchParams.get('api_key'), null);
    store.set('scholarmatch_openalex_api_key', 'OAKEY');
    assert.equal(new URL(buildWorksUrl('q', [], 2023)).searchParams.get('api_key'), 'OAKEY');
});

test('mergeAuthorDetails adds h-index and current institution', () => {
    const [c] = mergeAuthorDetails(aggregateLastAuthors(works, ['DE']).slice(0, 1), [
        { id: 'https://openalex.org/A200', display_name: 'Anna Weber', summary_stats: { h_index: 31 }, last_known_institutions: [{ display_name: 'TUM', country_code: 'DE' }], topics: [{ display_name: 'Fault Detection' }] },
    ]);
    assert.equal(c.hIndex, 31);
    assert.equal(c.institution, 'TUM');
    assert.deepEqual(c.topics, ['Fault Detection']);
});

test('candidateToScholarship never invents funding, deadlines or a score', () => {
    const [c] = aggregateLastAuthors(works, ['DE']);
    const s = candidateToScholarship(c, { reason: 'x' });
    assert.equal(s.matchScore, undefined);
    assert.equal(s.deadline, undefined);
    assert.match(String(s.fundingType), /^Unknown/);
    assert.equal(s.country, 'Germany');
    assert.equal(s.recentPublications?.length, 2);
});

test('discoverResearchers calls OpenAlex and drops researchers who moved country', async () => {
    const calls = mockFetch(url => {
        if (url.includes('/works?')) return { body: { results: works } };
        if (url.includes('/authors?')) return { body: { results: [
            { id: 'https://openalex.org/A200', display_name: 'Anna Weber', summary_stats: { h_index: 31 }, last_known_institutions: [{ display_name: 'TUM', country_code: 'DE' }] },
            { id: 'https://openalex.org/A300', display_name: 'Jan Novak', last_known_institutions: [{ display_name: 'ETH Zurich', country_code: 'CH' }] },
        ] } };
        throw new Error('unexpected ' + url);
    });
    const res = await discoverResearchers({ topics: ['fault detection'], targetCountry: 'germany' });
    assert.equal(calls.length, 2);
    assert.deepEqual(res.candidates.map(c => c.authorId), ['A200']);
    assert.equal(res.papersScanned, 4);
});

test('discoverResearchers explains a 429 from OpenAlex', async () => {
    mockFetch(() => ({ status: 429, body: {} }));
    await assert.rejects(discoverResearchers({ topics: ['robotics'], targetCountry: 'global' }), /daily free limit/);
});

test('discoverResearchers refuses to search with no topics', async () => {
    await assert.rejects(discoverResearchers({ topics: [], targetCountry: 'global' }), /research topics/);
});

// ---------- Gemini client ----------

const geminiReply = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });

test('extractText and parseJsonLoose handle normal and fenced replies', () => {
    assert.equal(extractText(geminiReply('hi')), 'hi');
    assert.equal(extractText({}), '');
    assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
});

test('generateText needs a key', async () => {
    assert.equal(isAiEnabled(), false);
    await assert.rejects(generateText('x'), /No Gemini API key/);
});

test('generateText falls back to the next model on 429/503', async () => {
    setApiKey('KEY');
    const calls = mockFetch(url => (url.includes(GEMINI_MODELS[0]) ? { status: 429, body: { error: { message: 'quota' } } } : { body: geminiReply('ok') }));
    assert.equal(await generateText('x'), 'ok');
    assert.equal(calls.length, 2);
});

test('generateText stops at once on a bad key (403) and sends the key as a header, not in the URL', async () => {
    setApiKey('BADKEY');
    let headerKey = '';
    const calls = mockFetch((_url, init) => {
        headerKey = init?.headers?.['x-goog-api-key'];
        return { status: 403, body: { error: { message: 'API key not valid' } } };
    });
    await assert.rejects(generateText('x'), /API key not valid/);
    assert.equal(calls.length, 1);
    assert.equal(headerKey, 'BADKEY');
    assert.ok(!calls[0].includes('BADKEY'));
});

// ---------- AI ranking ----------

test('rankCandidatesWithAi sorts by score, ignores bad indexes, keeps skipped researchers', async () => {
    setApiKey('KEY');
    const candidates = aggregateLastAuthors(works, []);
    mockFetch(() => ({ body: geminiReply(JSON.stringify({ matches: [
        { index: 1, score: 40, researchArea: 'process anomaly detection', reason: 'some overlap', keywords: ['anomaly'] },
        { index: 0, score: 88, researchArea: 'fault detection', reason: 'CV LSTM project matches W1', keywords: ['fault detection'] },
        { index: 99, score: 100, researchArea: 'fake', reason: 'fake', keywords: [] },
    ] })) }));
    const ranked = await rankCandidatesWithAi('CV text', candidates);
    // candidates order: A200 (2 papers), A400 (more citations), A300
    assert.deepEqual(ranked.map(r => r.candidate.authorId), ['A200', 'A400', 'A300']);
    assert.equal(ranked[0].score, 88);
    assert.equal(ranked[2].reason, 'Not scored by AI.');
});

test('matchProfessors without AI returns real researchers with no score', async () => {
    mockFetch(url => (url.includes('/works?') ? { body: { results: works } } : { body: { results: [] } }));
    const out = await matchProfessors('I worked on fault detection and predictive maintenance in oil and gas.', 'germany');
    assert.equal(out.length, 2);
    assert.ok(out.every(o => o.matchScore === undefined));
    assert.match(out[0].reasonForMatch, /recent paper/);
});

test('matchProfessors with AI uses AI topics and AI scores', async () => {
    setApiKey('KEY');
    const calls = mockFetch(url => {
        if (url.includes('generativelanguage')) {
            // First call: CV analysis. Second: ranking.
            const n = calls.filter(c => c.includes('generativelanguage')).length;
            if (n === 1) {
                return { body: geminiReply(JSON.stringify({
                    summary: 's', readinessScore: 60, topResearchFields: ['Control'], searchTopics: ['fault detection'], suggestedKeywords: [],
                    strengths: [], gaps: [], recommendations: [], researchProficiencies: [],
                })) };
            }
            return { body: geminiReply(JSON.stringify({ matches: [{ index: 0, score: 77, researchArea: 'fault detection', reason: 'fits', keywords: [] }] })) };
        }
        if (url.includes('/works?')) {
            assert.match(new URL(url).searchParams.get("search") || "", /fault detection/);
            return { body: { results: works } };
        }
        return { body: { results: [] } };
    });
    const out = await matchProfessors('a cv about something unusual', 'germany');
    assert.equal(out[0].matchScore, 77);
    assert.equal(out[1].matchScore, undefined, 'unscored researcher shows no score');
});

// ---------- topic extraction & evidence check ----------

test('extractTopicsHeuristic prefers longer phrases', () => {
    const t = extractTopicsHeuristic('Thesis: deep learning for fault detection in safety instrumented systems.');
    assert.deepEqual(t, ['safety instrumented systems', 'fault detection', 'deep learning']);
});

test('auditFacultyOpportunity never passes funding and does not pass without evidence', () => {
    const bare = auditFacultyOpportunity({ professorName: 'X', institution: 'Y', researchArea: 'Z', link: '', reasonForMatch: '', universityTier: 'Not ranked' }, 'cv');
    assert.equal(bare.overallScore, 0);
    assert.equal(bare.overallStatus, 'warning');
    assert.equal(bare.gates.tierFundingGate.passed, false);

    const [c] = aggregateLastAuthors(works, ['DE']);
    const s = candidateToScholarship(c, { reason: 'r', keywords: ['fault detection'] });
    const audit = auditFacultyOpportunity(s as any, 'my thesis was on fault detection');
    assert.equal(audit.gates.openAlexCitationGate.passed, true);
    assert.equal(audit.gates.cvGroundingGate.passed, true);
    assert.equal(audit.gates.tierFundingGate.passed, false);
    assert.equal(audit.badgeLabel, 'Evidence: 3/4 checks passed');
});

test('draftDocumentWithAi sends a no-invention system rule and the CV', async () => {
    const { draftDocumentWithAi } = await import('../services/aiFeatures');
    setApiKey('KEY');
    let sent: any = null;
    mockFetch((_url, init) => {
        sent = JSON.parse(init.body);
        return { body: geminiReply('Dear Professor Weber, ...') };
    });
    const out = await draftDocumentWithAi({ cvText: 'MY CV', positionDetails: 'Prof. Weber, TUM', docPrompt: 'Write an email.' });
    assert.equal(out, 'Dear Professor Weber, ...');
    assert.match(sent.systemInstruction.parts[0].text, /Never invent/);
    assert.match(sent.contents[0].parts[0].text, /MY CV/);
});
