/**
 * Real professor discovery from the OpenAlex scholarly database.
 *
 * Flow:
 *  1. Search recent papers (last ~3 years) on the candidate's research topics,
 *     limited to institutions in the target country.
 *  2. Take the LAST author of each paper as the likely lab head (PI) — the usual
 *     convention in science and engineering.
 *  3. Group papers by author and keep the researchers with the most matching papers.
 *  4. Look up their h-index, current institution and ORCID.
 *
 * Everything returned here comes from OpenAlex. Nothing is invented. Funding,
 * deadlines and open positions are NOT known and are labelled as unverified.
 */

import { Scholarship } from '../types';
import { getApiKey as getGeminiKey } from './aiClient';

const OPENALEX_BASE = 'https://api.openalex.org';
const OPENALEX_KEY_STORAGE = 'scholarmatch_openalex_api_key';
const FETCH_TIMEOUT_MS = 15000;

export const COUNTRY_CODES: Record<string, string[]> = {
    global: [],
    usa: ['US'],
    canada: ['CA'],
    uk: ['GB'],
    germany: ['DE'],
    'south-korea': ['KR'],
    japan: ['JP'],
    france: ['FR'],
    australia: ['AU'],
    singapore: ['SG'],
    poland: ['PL'],
    belgium: ['BE'],
    // Erasmus Mundus consortia are European; search across the main partner countries.
    'erasmus-mundus': ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'PT', 'SE', 'FI', 'PL', 'AT', 'IE', 'DK', 'CZ'],
};

const COUNTRY_NAMES: Record<string, string> = {
    US: 'United States', CA: 'Canada', GB: 'United Kingdom', DE: 'Germany', KR: 'South Korea',
    JP: 'Japan', FR: 'France', AU: 'Australia', SG: 'Singapore', PL: 'Poland', BE: 'Belgium',
    IT: 'Italy', ES: 'Spain', NL: 'Netherlands', PT: 'Portugal', SE: 'Sweden', FI: 'Finland',
    AT: 'Austria', IE: 'Ireland', DK: 'Denmark', CZ: 'Czechia', CH: 'Switzerland', CN: 'China',
    IN: 'India', PK: 'Pakistan',
};

export function countryName(code?: string): string {
    if (!code) return '';
    return COUNTRY_NAMES[code.toUpperCase()] || code.toUpperCase();
}

// ---------- OpenAlex key (optional) ----------

export function getOpenAlexKey(): string {
    try {
        return (localStorage.getItem(OPENALEX_KEY_STORAGE) || '').trim();
    } catch {
        return '';
    }
}

export function setOpenAlexKey(key: string): void {
    try {
        const clean = key.trim();
        if (clean) localStorage.setItem(OPENALEX_KEY_STORAGE, clean);
        else localStorage.removeItem(OPENALEX_KEY_STORAGE);
    } catch {}
}

// ---------- Types ----------

export interface OpenAlexAuthorship {
    author_position?: 'first' | 'middle' | 'last' | string;
    author?: { id?: string; display_name?: string; orcid?: string | null };
    institutions?: Array<{ id?: string; display_name?: string; country_code?: string | null; type?: string | null }>;
}

export interface OpenAlexWork {
    id?: string;
    title?: string | null;
    display_name?: string | null;
    publication_year?: number;
    doi?: string | null;
    cited_by_count?: number;
    authorships?: OpenAlexAuthorship[];
}

export interface OpenAlexAuthorDetail {
    id?: string;
    display_name?: string;
    orcid?: string | null;
    works_count?: number;
    cited_by_count?: number;
    summary_stats?: { h_index?: number; i10_index?: number; '2yr_mean_citedness'?: number };
    last_known_institutions?: Array<{ id?: string; display_name?: string; country_code?: string | null; type?: string | null }>;
    topics?: Array<{ display_name?: string }>;
}

export interface MatchingPaper {
    title: string;
    year: number;
    doi?: string;
    citations: number;
}

export interface ResearcherCandidate {
    authorId: string; // short form, e.g. A5023888391
    name: string;
    institution: string;
    countryCode: string;
    orcid?: string;
    hIndex?: number;
    worksCount?: number;
    totalCitations?: number;
    topics: string[];
    matchingPapers: MatchingPaper[];
}

// ---------- Helpers ----------

export function shortId(id?: string): string {
    if (!id) return '';
    const m = id.match(/([AWI]\d+)$/i);
    return m ? m[1].toUpperCase() : id;
}

function cleanDoi(doi?: string | null): string | undefined {
    if (!doi) return undefined;
    return doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
}

/** Build a search phrase OpenAlex can use: the candidate's topics joined with OR. */
export function buildSearchQuery(topics: string[]): string {
    const cleaned = topics
        .map(t => t.replace(/["()|]/g, ' ').replace(/\s+/g, ' ').trim())
        .filter(t => t.length > 2)
        .slice(0, 5);
    if (cleaned.length === 0) return '';
    return cleaned.map(t => (t.includes(' ') ? `"${t}"` : t)).join(' OR ');
}

export function buildWorksUrl(query: string, countryCodes: string[], fromYear: number, perPage = 100): string {
    const filters = [`from_publication_date:${fromYear}-01-01`, 'type:article|preprint|review'];
    if (countryCodes.length > 0) {
        filters.push(`institutions.country_code:${countryCodes.map(c => c.toLowerCase()).join('|')}`);
    }
    const params = new URLSearchParams({
        search: query,
        filter: filters.join(','),
        'per-page': String(perPage),
        select: 'id,display_name,publication_year,doi,cited_by_count,authorships',
    });
    const key = getOpenAlexKey();
    if (key) params.set('api_key', key);
    return `${OPENALEX_BASE}/works?${params.toString()}`;
}

export function buildAuthorsUrl(authorIds: string[]): string {
    const params = new URLSearchParams({
        filter: `openalex:${authorIds.join('|')}`,
        'per-page': String(Math.min(authorIds.length, 50)),
        select: 'id,display_name,orcid,works_count,cited_by_count,summary_stats,last_known_institutions,topics',
    });
    const key = getOpenAlexKey();
    if (key) params.set('api_key', key);
    return `${OPENALEX_BASE}/authors?${params.toString()}`;
}

async function fetchJson(url: string): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
        if (res.status === 429) {
            throw new Error('OpenAlex daily free limit reached. Add a free OpenAlex key in AI settings, or try again tomorrow.');
        }
        if (!res.ok) throw new Error(`OpenAlex returned HTTP ${res.status}.`);
        return await res.json();
    } catch (err: any) {
        if (err?.name === 'AbortError') throw new Error('OpenAlex took too long to answer. Please try again.');
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Group papers by their last author (the likely lab head).
 * Only authors whose institution on that paper is in the target countries are kept.
 */
export function aggregateLastAuthors(works: OpenAlexWork[], countryCodes: string[]): ResearcherCandidate[] {
    const allowed = new Set(countryCodes.map(c => c.toUpperCase()));
    const byAuthor = new Map<string, ResearcherCandidate>();

    for (const work of works) {
        const authorships = work.authorships || [];
        if (authorships.length === 0) continue;
        const pi =
            authorships.find(a => a.author_position === 'last') ||
            (authorships.length === 1 ? authorships[0] : undefined);
        if (!pi?.author?.id || !pi.author.display_name) continue;

        const inst = (pi.institutions || []).find(i => !allowed.size || (i.country_code && allowed.has(i.country_code.toUpperCase())));
        if (!inst) continue;

        const id = shortId(pi.author.id);
        const title = (work.display_name || work.title || '').trim();
        if (!title) continue;

        let entry = byAuthor.get(id);
        if (!entry) {
            entry = {
                authorId: id,
                name: pi.author.display_name,
                institution: inst.display_name || '',
                countryCode: (inst.country_code || '').toUpperCase(),
                orcid: pi.author.orcid || undefined,
                topics: [],
                matchingPapers: [],
            };
            byAuthor.set(id, entry);
        }
        if (!entry.matchingPapers.some(p => p.title === title)) {
            entry.matchingPapers.push({
                title,
                year: work.publication_year || 0,
                doi: cleanDoi(work.doi),
                citations: work.cited_by_count || 0,
            });
        }
    }

    const list = Array.from(byAuthor.values());
    for (const c of list) c.matchingPapers.sort((a, b) => b.year - a.year || b.citations - a.citations);
    list.sort((a, b) => {
        const byCount = b.matchingPapers.length - a.matchingPapers.length;
        if (byCount !== 0) return byCount;
        const citeA = a.matchingPapers.reduce((s, p) => s + p.citations, 0);
        const citeB = b.matchingPapers.reduce((s, p) => s + p.citations, 0);
        return citeB - citeA;
    });
    return list;
}

/** Add h-index, current institution and topics from the OpenAlex author records. */
export function mergeAuthorDetails(candidates: ResearcherCandidate[], details: OpenAlexAuthorDetail[]): ResearcherCandidate[] {
    const byId = new Map(details.map(d => [shortId(d.id), d]));
    return candidates.map(c => {
        const d = byId.get(c.authorId);
        if (!d) return c;
        const current = d.last_known_institutions?.[0];
        return {
            ...c,
            name: d.display_name || c.name,
            institution: current?.display_name || c.institution,
            countryCode: (current?.country_code || c.countryCode || '').toUpperCase(),
            orcid: d.orcid || c.orcid,
            hIndex: d.summary_stats?.h_index,
            worksCount: d.works_count,
            totalCitations: d.cited_by_count,
            topics: (d.topics || []).map(t => t.display_name || '').filter(Boolean).slice(0, 5),
        };
    });
}

export interface DiscoverOptions {
    topics: string[];
    targetCountry: string; // key of COUNTRY_CODES
    maxResearchers?: number;
    yearsBack?: number;
}

export interface DiscoverResult {
    candidates: ResearcherCandidate[];
    papersScanned: number;
    query: string;
}

export async function discoverResearchers(opts: DiscoverOptions): Promise<DiscoverResult> {
    const query = buildSearchQuery(opts.topics);
    if (!query) throw new Error('Could not find research topics in your CV to search for. Add your research interests or thesis topic to the CV.');

    const codes = COUNTRY_CODES[opts.targetCountry] ?? [];
    const fromYear = new Date().getFullYear() - (opts.yearsBack ?? 3);
    const max = opts.maxResearchers ?? 15;

    const worksData = await fetchJson(buildWorksUrl(query, codes, fromYear));
    const works: OpenAlexWork[] = Array.isArray(worksData?.results) ? worksData.results : [];
    let candidates = aggregateLastAuthors(works, codes).slice(0, max);

    if (candidates.length > 0) {
        try {
            const authorsData = await fetchJson(buildAuthorsUrl(candidates.map(c => c.authorId)));
            const details: OpenAlexAuthorDetail[] = Array.isArray(authorsData?.results) ? authorsData.results : [];
            candidates = mergeAuthorDetails(candidates, details);
            // Drop people who have since moved out of the target country.
            if (codes.length > 0) {
                const allowed = new Set(codes);
                candidates = candidates.filter(c => !c.countryCode || allowed.has(c.countryCode));
            }
        } catch (err) {
            // Author details are a bonus; the paper-based list is still real.
            console.info('[OpenAlex] Author detail lookup failed; continuing without h-index.', err);
        }
    }

    return { candidates, papersScanned: works.length, query };
}

/** Convert a real researcher into the app's Scholarship card. Unknowns are labelled, not invented. */
export function candidateToScholarship(
    c: ResearcherCandidate,
    match: { score?: number; reason: string; researchArea?: string; keywords?: string[] }
): Omit<Scholarship, 'id' | 'feedback'> {
    const scholarSearch = `https://scholar.google.com/citations?view_op=search_authors&mauthors=${encodeURIComponent(`${c.name} ${c.institution}`)}`;
    const profileUrl = `https://openalex.org/authors/${c.authorId}`;
    return {
        professorName: c.name,
        institution: c.institution,
        country: countryName(c.countryCode),
        researchArea: match.researchArea || c.topics.slice(0, 3).join(', ') || c.matchingPapers[0]?.title || 'See recent papers',
        link: c.orcid || profileUrl,
        officialLabUrl: undefined,
        scholarUrl: scholarSearch,
        reasonForMatch: match.reason,
        matchScore: match.score,
        universityTier: 'Not ranked',
        fundingType: 'Unknown – check the lab website or email the professor',
        keyKeywords: match.keywords || c.topics.slice(0, 5),
        openAlexAuthorId: c.authorId,
        recentPublications: c.matchingPapers.slice(0, 5).map(p => ({
            title: p.title,
            year: p.year,
            doi: p.doi,
            citations: p.citations,
        })),
        isCuratedVerified: false,
        labAffiliationDepartment: undefined,
        ranking: c.hIndex !== undefined ? `h-index ${c.hIndex} (OpenAlex)` : undefined,
        applicationRequirements: undefined,
        deadline: undefined,
    };
}

// Re-exported so callers can tell if AI ranking is possible without importing aiClient.
export function hasGeminiKey(): boolean {
    return getGeminiKey().length > 0;
}
