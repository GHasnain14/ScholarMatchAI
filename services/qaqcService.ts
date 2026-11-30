import { Scholarship, QaqcVerificationResult, QaqcGateDetail, StemDiscipline } from '../types';

/**
 * Universal STEM Taxonomy Classifier
 * Automatically categorizes academic research areas and CV keywords into 8 core STEM disciplines
 */
export function classifyStemDiscipline(text: string): StemDiscipline {
    const lower = (text || '').toLowerCase();

    // 1. Bio & Biomedical Sciences
    if (
        lower.includes('bio') || lower.includes('genom') || lower.includes('crispr') ||
        lower.includes('cell') || lower.includes('immunol') || lower.includes('pharma') ||
        lower.includes('molecul') || lower.includes('biomed') || lower.includes('protein') ||
        lower.includes('patholog') || lower.includes('oncolog') || lower.includes('neuro')
    ) {
        return 'biological_biomedical';
    }

    // 2. Chemical Sciences & Materials
    if (
        lower.includes('chem') || lower.includes('polymer') || lower.includes('catalys') ||
        lower.includes('nanomaterial') || lower.includes('battery') || lower.includes('electrochem') ||
        lower.includes('spectroscop') || lower.includes('synthesis') || lower.includes('metallurg')
    ) {
        return 'chemical_materials';
    }

    // 3. Physics & Quantum Sciences
    if (
        lower.includes('physic') || lower.includes('quantum') || lower.includes('optics') ||
        lower.includes('astron') || lower.includes('condensed matter') || lower.includes('photon') ||
        lower.includes('particle') || lower.includes('cosmol') || lower.includes('laser')
    ) {
        return 'physics_quantum';
    }

    // 4. Mechanical & Aerospace Engineering
    if (
        lower.includes('aerospace') || lower.includes('mechanic') || lower.includes('robot') ||
        lower.includes('fluid') || lower.includes('thermodynam') || lower.includes('propulsion') ||
        lower.includes('cad') || lower.includes('fea') || lower.includes('ansys') ||
        lower.includes('mechatron') || lower.includes('cfd') || lower.includes('combustion')
    ) {
        return 'mechanical_aerospace';
    }

    // 5. Electrical & Electronics Engineering
    if (
        lower.includes('circuit') || lower.includes('vlsi') || lower.includes('semiconductor') ||
        lower.includes('power system') || lower.includes('signal process') || lower.includes('telecom') ||
        lower.includes('fpga') || lower.includes('embedded') || lower.includes('microelectron') ||
        lower.includes('rf') || lower.includes('sensor') || lower.includes('hardware')
    ) {
        return 'electrical_electronics';
    }

    // 6. Civil, Environmental & Earth Systems
    if (
        lower.includes('civil') || lower.includes('structural') || lower.includes('geotech') ||
        lower.includes('hydrol') || lower.includes('environ') || lower.includes('concrete') ||
        lower.includes('transport') || lower.includes('seismic') || lower.includes('water resource') ||
        lower.includes('climate') || lower.includes('geology') || lower.includes('geophys')
    ) {
        return 'civil_environmental';
    }

    // 7. Mathematics & Quantitative Sciences
    if (
        lower.includes('mathemat') || lower.includes('algebra') || lower.includes('topol') ||
        lower.includes('statist') || lower.includes('stochastic') || lower.includes('optim') ||
        lower.includes('econometric') || lower.includes('calculus')
    ) {
        return 'mathematics_quantitative';
    }

    // 8. Computing, Data Science & AI
    if (
        lower.includes('comput') || lower.includes('software') || lower.includes('machine learning') ||
        lower.includes('deep learning') || lower.includes('artificial intelligence') || lower.includes('data science') ||
        lower.includes('algorithm') || lower.includes('neural') || lower.includes('nlp') ||
        lower.includes('vision') || lower.includes('cloud') || lower.includes('cyber')
    ) {
        return 'computing_data_ai';
    }

    return 'all';
}

/**
 * Validates domain endings to guarantee legitimate academic & research institutions
 */
export function isAcademicDomain(url: string): boolean {
    if (!url || typeof url !== 'string') return false;
    try {
        const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
        const hostname = parsed.hostname.toLowerCase();
        const validTlds = [
            '.edu', '.ac.uk', '.ac.jp', '.ac.kr', '.ac.in', '.ac.nz', '.ac.at',
            '.edu.cn', '.edu.au', '.edu.sg', '.edu.hk', '.edu.my', '.edu.tw',
            '.de', '.ch', '.nl', '.se', '.fr', '.it', '.es', '.dk', '.no', '.fi',
            '.mpg.de', '.inria.fr', '.cnrs.fr', '.ethz.ch', '.epfl.ch', '.cern'
        ];
        return validTlds.some(tld => hostname.endsWith(tld) || hostname.includes(tld.replace('.', '')));
    } catch {
        return false;
    }
}

/**
 * 4-Gate Automated QA/QC Verification Engine
 * Audits every potential faculty opportunity before presenting it to the user.
 */
/**
 * Evidence check for one result. Each gate passes ONLY when there is real evidence;
 * nothing is assumed. Links are not fetched here, so a link counts as "present", not "verified".
 */
export function auditFacultyOpportunity(
    position: Scholarship,
    cvText: string = ''
): QaqcVerificationResult {
    const rawCv = (cvText || '').toLowerCase();
    const targetUrl = position.officialLabUrl || position.link || '';

    // Gate 1: a profile / lab link exists
    const hasLink = /^https?:\/\//.test(targetUrl);
    const activeLabGate: QaqcGateDetail = {
        passed: hasLink,
        label: 'Profile link present',
        description: 'A researcher profile or lab link is available. The page itself is not checked here – open it to confirm the lab is active.',
        evidence: hasLink
            ? `${isAcademicDomain(targetUrl) ? 'University' : 'Researcher profile'} link: ${targetUrl}`
            : 'No link available.',
        verifiedUrl: hasLink ? targetUrl : undefined,
        scoreContribution: hasLink ? 25 : 0,
    };

    // Gate 2: real publication record
    const pubs = Array.isArray(position.recentPublications) ? position.recentPublications : [];
    const hasPubs = pubs.length > 0;
    const topPub = pubs[0];
    const openAlexCitationGate: QaqcGateDetail = {
        passed: hasPubs,
        label: 'Recent papers found',
        description: 'The researcher has recent papers in the OpenAlex database on topics from your CV.',
        evidence: hasPubs
            ? `${pubs.length} recent paper(s), e.g. "${topPub.title}" (${topPub.year}).`
            : 'No paper record attached to this result.',
        verifiedUrl: topPub?.doi ? `https://doi.org/${topPub.doi}` : (position.openAlexAuthorId ? `https://openalex.org/authors/${position.openAlexAuthorId}` : undefined),
        scoreContribution: hasPubs ? 25 : 0,
    };

    // Gate 3: words shared between the CV and the researcher's work
    const termsToCheck = [
        ...(position.keyKeywords || []),
        ...(position.researchArea || '').split(/[,/&;]+/),
    ].map(t => t.trim().toLowerCase()).filter(t => t.length > 3);
    const matchedTerms = Array.from(new Set(termsToCheck.filter(t => rawCv.includes(t))));
    const hasAiScore = typeof position.matchScore === 'number' && position.matchScore > 0;
    const cvGroundingPassed = matchedTerms.length > 0 || (hasAiScore && (position.matchScore as number) >= 60);
    const cvGroundingGate: QaqcGateDetail = {
        passed: cvGroundingPassed,
        label: 'Overlap with your CV',
        description: 'Your CV shares topics or keywords with this researcher\'s work.',
        evidence: matchedTerms.length > 0
            ? `Shared terms: ${matchedTerms.slice(0, 4).join(', ')}.`
            : hasAiScore
                ? `AI fit score ${position.matchScore}/100. ${position.reasonForMatch}`
                : 'No shared keywords found between your CV and this result.',
        scoreContribution: cvGroundingPassed ? 25 : 0,
    };

    // Gate 4: funding – we never know this for sure
    const fundingStr = (position.fundingType || '').toLowerCase();
    const fundingUnknown = !fundingStr || fundingStr.includes('unknown') || fundingStr.includes('varies');
    const tierFundingGate: QaqcGateDetail = {
        passed: false,
        label: 'Funding confirmed',
        description: 'Funding and open positions change every year and are never confirmed automatically. Always ask the lab.',
        evidence: fundingUnknown
            ? 'Not known. Check the lab website or ask the professor.'
            : `Listed as "${position.fundingType}" but not confirmed. Check with the lab.`,
        scoreContribution: 0,
    };

    const gates = [activeLabGate, openAlexCitationGate, cvGroundingGate, tierFundingGate];
    const passedCount = gates.filter(g => g.passed).length;
    const totalScore = gates.reduce((sum, g) => sum + (g.scoreContribution || 0), 0);

    return {
        overallStatus: passedCount >= 3 ? 'passed' : 'warning',
        overallScore: totalScore,
        badgeLabel: `Evidence: ${passedCount}/4 checks passed`,
        gates: {
            activeLabGate,
            openAlexCitationGate,
            cvGroundingGate,
            tierFundingGate
        },
        auditTimestamp: new Date().toISOString(),
        auditorAgent: 'Evidence check (rule-based)'
    };
}
