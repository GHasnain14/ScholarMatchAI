import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Scholarship, DocumentType } from '../types';
import { 
    Star, 
    ExternalLink, 
    Calendar, 
    DollarSign, 
    TrendingUp, 
    Sparkles, 
    ThumbsUp, 
    ThumbsDown, 
    FileText, 
    Send, 
    ChevronDown, 
    Award, 
    GraduationCap, 
    Clock, 
    CheckCircle,
    Check,
    Bell,
    Flame,
    Mic,
    Search,
    ShieldCheck
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { calculateDaysRemaining } from '../services/deadlineNotificationService';
import { ProfessorProfileModal } from './ProfessorProfileModal';
import { QaqcAuditModal } from './QaqcAuditModal';

interface ScholarshipCardProps {
    scholarship: Scholarship;
    onDraft: (scholarship: Scholarship, docType: DocumentType) => void;
    onFeedback: (feedback: 'good' | 'poor') => void;
    onUpdateDeadline: (deadline: string) => void;
    onToggleBookmark?: (scholarshipId: string) => void;
    onUpdateStage?: (scholarshipId: string, stage: Scholarship['stage']) => void;
    onUpdateNotes?: (scholarshipId: string, notes: string) => void;
    onOpenGoogleScholar?: (scholarship: Scholarship) => void;
    onStartInterview?: (scholarship: Scholarship) => void;
}

const countryFlags: { [key: string]: { flag: string; color: string; bg: string } } = {
    'USA': { flag: '🇺🇸', color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800' },
    'United States': { flag: '🇺🇸', color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800' },
    'Canada': { flag: '🇨🇦', color: 'text-red-700 dark:text-red-300', bg: 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800' },
    'UK': { flag: '🇬🇧', color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800' },
    'United Kingdom': { flag: '🇬🇧', color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800' },
    'Germany': { flag: '🇩🇪', color: 'text-amber-800 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800' },
    'South Korea': { flag: '🇰🇷', color: 'text-pink-700 dark:text-pink-300', bg: 'bg-pink-50 dark:bg-pink-950/60 border-pink-200 dark:border-pink-800' },
    'Korea': { flag: '🇰🇷', color: 'text-pink-700 dark:text-pink-300', bg: 'bg-pink-50 dark:bg-pink-950/60 border-pink-200 dark:border-pink-800' },
    'Japan': { flag: '🇯🇵', color: 'text-red-800 dark:text-red-300', bg: 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800' },
    'France': { flag: '🇫🇷', color: 'text-indigo-700 dark:text-indigo-300', bg: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800' },
    'European Union (EMJMD)': { flag: '🇪🇺', color: 'text-violet-700 dark:text-violet-300', bg: 'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800' },
    'Australia': { flag: '🇦🇺', color: 'text-teal-700 dark:text-teal-300', bg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800' },
    'Singapore': { flag: '🇸🇬', color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800' },
    'Poland': { flag: '🇵🇱', color: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800' },
    'Belgium': { flag: '🇧🇪', color: 'text-yellow-700 dark:text-yellow-300', bg: 'bg-yellow-50 dark:bg-yellow-950/60 border-yellow-200 dark:border-yellow-800' },
};

const tierStyles: { [key: string]: { badge: string; border: string } } = {
    'Top-Tier': {
        badge: 'bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 font-bold shadow-xs',
        border: 'border-amber-300/80 dark:border-amber-600/40',
    },
    'Mid-Tier': {
        badge: 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white font-bold shadow-xs',
        border: 'border-blue-200 dark:border-blue-800',
    },
    'Low-Rank': {
        badge: 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold',
        border: 'border-slate-200 dark:border-slate-700',
    },
    'Emerging': {
        badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 font-semibold',
        border: 'border-emerald-200 dark:border-emerald-800',
    },
};

const STAGES: Scholarship['stage'][] = [
    'Discovered',
    'Professors Contacted',
    'SOP Drafted',
    'Interview Scheduled',
    'Application Submitted',
    'Offer Received',
];

export const ScholarshipCard: React.FC<ScholarshipCardProps> = ({
    scholarship,
    onDraft,
    onFeedback,
    onUpdateDeadline,
    onToggleBookmark,
    onUpdateStage,
    onUpdateNotes,
    onOpenGoogleScholar,
    onStartInterview,
}) => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [isQaqcModalOpen, setIsQaqcModalOpen] = useState(false);
    const [isEditingDeadline, setIsEditingDeadline] = useState(false);
    const [isEditingNotes, setIsEditingNotes] = useState(false);
    const [notesText, setNotesText] = useState(scholarship.notes || '');
    const menuRef = useRef<HTMLDivElement>(null);
    const profileMenuRef = useRef<HTMLDivElement>(null);

    const profileUrls = useMemo(() => {
        const profName = (scholarship.professorName || '').trim();
        const inst = (scholarship.institution || '').trim();
        const scholarUrl = scholarship.scholarUrl || `https://scholar.google.com/citations?view_op=search_authors&mauthors=${encodeURIComponent(`${profName} ${inst}`)}`;
        const googleSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${profName} ${inst} official faculty lab website`)}`;

        let primaryUrl = scholarship.officialLabUrl || scholarship.link;
        if (!primaryUrl || primaryUrl === '#' || !primaryUrl.startsWith('http') || primaryUrl.includes('example.com') || primaryUrl.includes('localhost') || primaryUrl.includes('gist.ac.kr')) {
            primaryUrl = scholarUrl;
        }

        const hasDedicatedLabUrl = Boolean(primaryUrl && primaryUrl !== scholarUrl && !primaryUrl.includes('scholar.google.com'));

        // Route external lab URLs through safe resolver to guarantee zero 404
        const safeLabUrl = hasDedicatedLabUrl
            ? `/api/resolve-professor-link?url=${encodeURIComponent(primaryUrl)}&name=${encodeURIComponent(profName)}&inst=${encodeURIComponent(inst)}`
            : scholarUrl;

        return {
            primaryUrl,
            safeLabUrl,
            scholarUrl,
            googleSearchUrl,
            hasDedicatedLabUrl
        };
    }, [scholarship.professorName, scholarship.institution, scholarship.link, scholarship.officialLabUrl, scholarship.scholarUrl]);

    const getFullUrl = (url: string): string => {
        if (!url) return profileUrls.scholarUrl;
        if (url.startsWith('http://') || url.startsWith('https://')) return url;
        return `https://${url}`;
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsMenuOpen(false);
            }
            if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
                setIsProfileMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleDraftClick = (docType: DocumentType) => {
        onDraft(scholarship, docType);
        setIsMenuOpen(false);
    };

    const handleStageSelect = (stage: Scholarship['stage']) => {
        if (stage === 'Offer Received') {
            try {
                confetti({
                    particleCount: 80,
                    spread: 70,
                    origin: { y: 0.6 },
                });
            } catch (e) {
                // Ignore confetti error
            }
        }
        if (scholarship.id && onUpdateStage) {
            onUpdateStage(scholarship.id, stage);
        }
    };

    const documentOptions = [
        { type: DocumentType.Email, label: '✉️ Outreach Email to Professor' },
        { type: DocumentType.FollowUpEmail, label: '📬 2-Week Follow-up Email' },
        { type: DocumentType.StatementOfPurpose, label: '📜 Statement of Purpose (SOP)' },
        { type: DocumentType.MotivationLetter, label: '✍️ Letter of Motivation' },
        { type: DocumentType.CoverLetter, label: '📄 Formal Cover Letter' },
        { type: DocumentType.ResearchProposal, label: '🔬 1-Page Research Proposal' },
        { type: DocumentType.InterviewPrep, label: '🎯 Interview Q&A Cheat Sheet' },
    ];

    const tier = scholarship.universityTier || 'Mid-Tier';
    const tierMeta = tierStyles[tier] || tierStyles['Mid-Tier'];
    // Only show a score when AI actually produced one. No invented numbers.
    const matchScore = typeof scholarship.matchScore === 'number' && scholarship.matchScore > 0 ? scholarship.matchScore : null;
    const checksPassed = scholarship.qaqc ? Object.values(scholarship.qaqc.gates).filter(g => g.passed).length : null;

    const countryInfo = scholarship.country ? countryFlags[scholarship.country] || { flag: '🌐', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' } : null;

    const daysRemaining = calculateDaysRemaining(scholarship.deadline);
    const isThreeDaysRemaining = daysRemaining === 3;
    const isCriticalDeadline = daysRemaining !== null && daysRemaining <= 3 && daysRemaining >= 0;
    const isDeadlinePassed = daysRemaining !== null && daysRemaining < 0;
    const isDeadlineSoon = daysRemaining !== null && daysRemaining <= 7 && daysRemaining >= 0;

    const handleSetThreeDaysFromNow = () => {
        const target = new Date();
        target.setDate(target.getDate() + 3);
        const yyyy = target.getFullYear();
        const mm = String(target.getMonth() + 1).padStart(2, '0');
        const dd = String(target.getDate()).padStart(2, '0');
        onUpdateDeadline(`${yyyy}-${mm}-${dd}`);
    };

    return (
        <div 
            id={`scholarship-card-${scholarship.id || scholarship.professorName.toLowerCase().replace(/\s+/g, '-')}`}
            className={`group relative rounded-3xl bg-white dark:bg-slate-800/90 border transition-all duration-300 hover:shadow-xl hover:-translate-y-1 flex flex-col justify-between overflow-hidden ${
                scholarship.feedback === 'good'
                    ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-emerald-500/5'
                    : scholarship.feedback === 'poor'
                    ? 'border-rose-400/80 opacity-75'
                    : isDeadlineSoon
                    ? 'border-rose-400 dark:border-rose-600/80 ring-2 ring-rose-400/20 shadow-rose-500/10'
                    : scholarship.bookmarked
                    ? 'border-amber-400 ring-2 ring-amber-400/20'
                    : 'border-slate-200/80 dark:border-slate-700/80 shadow-md'
            }`}
        >
            {/* Top Accent Strip with matchScore */}
            <div className={`h-1.5 w-full ${
                isDeadlineSoon
                    ? 'bg-gradient-to-r from-rose-500 via-amber-500 to-indigo-500'
                    : 'bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500'
            }`} />

            <div className="p-5 sm:p-6 flex-grow flex flex-col space-y-4">
                {/* Header Row: Country, Tier, Priority Badge, Star Bookmark */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {countryInfo && (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${countryInfo.bg} ${countryInfo.color}`}>
                                <span>{countryInfo.flag}</span>
                                <span>{scholarship.country}</span>
                            </span>
                        )}
                        {tier === 'Not ranked' ? (
                            scholarship.ranking && (
                                <span title="Research impact from OpenAlex (not a university ranking)" className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${tierStyles['Low-Rank'].badge}`}>
                                    <Award className="w-3 h-3" />
                                    {scholarship.ranking}
                                </span>
                            )
                        ) : (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${tierMeta.badge}`}>
                                <Award className="w-3 h-3" />
                                {tier}
                            </span>
                        )}
                        {scholarship.fundingType && (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                scholarship.fundingType.toLowerCase().startsWith('unknown')
                                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            }`}>
                                💰 {scholarship.fundingType.toLowerCase().startsWith('unknown') ? 'Funding: not known – ask the lab' : scholarship.fundingType}
                            </span>
                        )}
                        {/* Visual Priority Badge for deadlines occurring within 7 days */}
                        {isDeadlineSoon && (
                            <span 
                                title={`Priority Opportunity: Deadline approaching in ${daysRemaining === 0 ? 'today' : `${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`}!`}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-rose-50 dark:bg-rose-950/90 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-700 shadow-2xs animate-pulse"
                            >
                                <Flame className="w-3 h-3 text-rose-500 fill-rose-500/40" />
                                <span>Priority</span>
                                <span className="text-[10px] font-bold opacity-90 lowercase">
                                    • {daysRemaining === 0 ? 'today' : `${daysRemaining}d`}
                                </span>
                            </span>
                        )}
                    </div>

                    {/* Match Score & QA/QC Verified & Bookmark Star */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setIsQaqcModalOpen(true)}
                            title="See which evidence checks this result passed"
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/80 dark:hover:bg-emerald-900/90 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 transition-colors shadow-2xs"
                        >
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{checksPassed !== null ? `Evidence ${checksPassed}/4` : 'Evidence check'}</span>
                        </button>
                        {matchScore !== null && (
                            <span title="AI fit score from Gemini, based on your CV and this researcher's recent papers" className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-2xs">
                                <Sparkles className="w-3 h-3" />
                                {matchScore}% AI fit
                            </span>
                        )}
                        {onToggleBookmark && scholarship.id && (
                            <button
                                type="button"
                                onClick={() => onToggleBookmark(scholarship.id!)}
                                title={scholarship.bookmarked ? 'Remove from saved' : 'Save opportunity'}
                                className={`p-1.5 rounded-xl transition-all ${
                                    scholarship.bookmarked
                                        ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/60 ring-1 ring-amber-400'
                                        : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-700'
                                }`}
                            >
                                <Star className={`w-4 h-4 ${scholarship.bookmarked ? 'fill-amber-400' : ''}`} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Professor / Lab Title & Institution */}
                <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-2 flex-wrap">
                            <a 
                                href={profileUrls.primaryUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Open official faculty profile of ${scholarship.professorName}`}
                                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors leading-snug flex items-center gap-1.5 group/link cursor-pointer"
                            >
                                <span>{scholarship.professorName}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-blue-500 opacity-75 group-hover/link:opacity-100 group-hover/link:translate-x-0.5 transition-all shrink-0" />
                            </a>
                            {scholarship.openAlexAuthorId && (
                                <span 
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40 shrink-0"
                                    title="Real researcher found in the OpenAlex paper database"
                                >
                                    <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                                    <span>OpenAlex</span>
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (onOpenGoogleScholar) {
                                    onOpenGoogleScholar(scholarship);
                                } else {
                                    window.open(`https://scholar.google.com/scholar?q=${encodeURIComponent(`${scholarship.professorName} ${scholarship.institution}`)}`, '_blank');
                                }
                            }}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-[#1a73e8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200/80 dark:border-blue-900 transition-colors shadow-2xs cursor-pointer"
                            title="Explore professor papers & citations on Google Scholar"
                        >
                            <GraduationCap className="w-3 h-3 text-[#4285F4]" />
                            <span>Scholar</span>
                        </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1">
                        <GraduationCap className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span>{scholarship.institution}</span>
                    </div>
                </div>

                {/* Research Focus Area */}
                <div className="p-3 rounded-2xl bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-purple-50/40 dark:from-slate-750 dark:via-slate-750 dark:to-slate-800 border border-blue-100/80 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 block mb-1">
                        Research Subfield & Lab Focus
                    </span>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                        {scholarship.researchArea}
                    </p>
                </div>

                {/* Match Rationale */}
                <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        Why You're a Strong Match:
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal bg-slate-50 dark:bg-slate-750 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700/60">
                        {scholarship.reasonForMatch}
                    </p>
                </div>

                {/* Subfield Keywords */}
                {scholarship.keyKeywords && scholarship.keyKeywords.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {scholarship.keyKeywords.map((kw, idx) => (
                            <span key={idx} className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                #{kw}
                            </span>
                        ))}
                    </div>
                )}

                {/* Extra Stats (Tuition/Ranking/Requirements) if available */}
                {(scholarship.tuitionFees || scholarship.ranking || (scholarship.applicationRequirements && scholarship.applicationRequirements.length > 0)) && (
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        {scholarship.tuitionFees && (
                            <div className="p-2 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
                                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                                    <DollarSign className="w-3 h-3" /> Tuition
                                </span>
                                <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                                    {scholarship.tuitionFees}
                                </p>
                            </div>
                        )}
                        {scholarship.ranking && (
                            <div className="p-2 rounded-xl bg-purple-50/50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/40">
                                <span className="text-[10px] font-bold text-purple-800 dark:text-purple-300 flex items-center gap-1">
                                    <TrendingUp className="w-3 h-3" /> Ranking
                                </span>
                                <p className="text-[11px] font-semibold text-purple-900 dark:text-purple-200 truncate">
                                    {scholarship.ranking}
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* Pipeline Stage Tracker */}
                <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-1.5">
                        <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Application Pipeline Stage:
                        </span>
                        <span className="text-blue-600 dark:text-blue-400 font-bold">
                            {scholarship.stage || 'Discovered'}
                        </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                        {STAGES.map((stg, i) => {
                            const isCurrent = (scholarship.stage || 'Discovered') === stg;
                            const isPassed = STAGES.indexOf(scholarship.stage || 'Discovered') >= i;
                            return (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => handleStageSelect(stg)}
                                    title={stg}
                                    className={`h-2 rounded-full transition-all ${
                                        isCurrent
                                            ? 'bg-blue-600 ring-2 ring-blue-400 ring-offset-1 dark:ring-offset-slate-900'
                                            : isPassed
                                            ? 'bg-blue-400 dark:bg-blue-500'
                                            : 'bg-slate-200 dark:bg-slate-700 hover:bg-slate-300'
                                    }`}
                                />
                            );
                        })}
                    </div>
                </div>

                {/* Deadline Selector */}
                <div className={`flex items-center justify-between p-2.5 rounded-xl border transition-colors ${
                    isThreeDaysRemaining
                        ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/80 ring-1 ring-amber-400/50'
                        : isCriticalDeadline
                        ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/80'
                        : isDeadlineSoon
                        ? 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                        : 'bg-slate-50 dark:bg-slate-750 border-slate-200/80 dark:border-slate-700'
                }`}>
                    <div className="flex items-center gap-2">
                        {isThreeDaysRemaining ? (
                            <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-bounce shrink-0" />
                        ) : isDeadlineSoon ? (
                            <Flame className="w-4 h-4 text-rose-500 shrink-0" />
                        ) : (
                            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div>
                            <span className="text-[10px] font-bold text-slate-400 block uppercase flex items-center gap-1">
                                Deadline 
                                {isThreeDaysRemaining && <span className="text-amber-600 font-extrabold">• 3-Day Alert Active</span>}
                                {!isThreeDaysRemaining && isDeadlineSoon && <span className="text-rose-600 dark:text-rose-400 font-extrabold">• Priority (&le; 7 Days)</span>}
                            </span>
                            {isEditingDeadline ? (
                                <div className="flex items-center gap-1 mt-0.5">
                                    <input
                                        type="date"
                                        value={scholarship.deadline || ''}
                                        onChange={(e) => onUpdateDeadline(e.target.value)}
                                        className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md px-2 py-0.5 focus:ring-1 focus:ring-blue-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleSetThreeDaysFromNow}
                                        className="text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded border border-amber-300"
                                        title="Quickly set deadline to exactly 3 days from today"
                                    >
                                        +3 Days
                                    </button>
                                </div>
                            ) : (
                                <span className={`text-xs font-bold ${
                                    isThreeDaysRemaining 
                                        ? 'text-amber-700 dark:text-amber-300 font-extrabold animate-pulse'
                                        : isCriticalDeadline 
                                        ? 'text-rose-600 dark:text-rose-400' 
                                        : isDeadlinePassed 
                                        ? 'text-slate-400 line-through' 
                                        : 'text-slate-700 dark:text-slate-200'
                                }`}>
                                    {scholarship.deadline ? new Date(scholarship.deadline).toLocaleDateString() : 'No deadline set'}
                                    {isThreeDaysRemaining && ' ⏰ (3 Days Left!)'}
                                    {!isThreeDaysRemaining && isCriticalDeadline && ` 🚨 (${daysRemaining === 0 ? 'Due Today' : `${daysRemaining}d Left`})`}
                                    {!isCriticalDeadline && isDeadlineSoon && ` ⚠️ (Priority • ${daysRemaining}d Left)`}
                                </span>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsEditingDeadline(!isEditingDeadline)}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1"
                    >
                        {isEditingDeadline ? 'Done' : scholarship.deadline ? 'Edit' : 'Set Date'}
                    </button>
                </div>
            </div>

            {/* Bottom Actions Bar */}
            <div className="px-5 py-4 bg-slate-50/80 dark:bg-slate-750/80 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                {/* Direct Link & Google Scholar */}
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Authentic Professor Profile Split Button */}
                    <div className="relative" ref={profileMenuRef}>
                        <div className="inline-flex items-center rounded-xl shadow-xs overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 transition-all">
                            <button
                                type="button"
                                onClick={() => setIsProfileModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:bg-black/10 transition-colors"
                                title="Open Verified Faculty & Lab Profile Hub"
                            >
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                                <span>Professor Profile</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                                className="px-1.5 py-1.5 text-white/80 hover:text-white hover:bg-black/20 border-l border-white/20 transition-colors cursor-pointer"
                                title="View authentic profile options & links"
                            >
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
                            </button>
                        </div>

                        {/* Dropdown Menu for Authentic Profile Options */}
                        {isProfileMenuOpen && (
                            <div className="absolute left-0 bottom-full mb-2 w-72 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 p-2 z-50 space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-150">
                                <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-700">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Authentic Faculty Profile Links
                                    </p>
                                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                        {scholarship.professorName}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsProfileMenuOpen(false);
                                        setIsProfileModalOpen(true);
                                    }}
                                    className="w-full text-left flex items-start gap-2.5 p-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors group cursor-pointer"
                                >
                                    <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                                Profile Hub
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Overview, publications, lab site & directory
                                        </p>
                                    </div>
                                </button>

                                {profileUrls.hasDedicatedLabUrl && (
                                    <a
                                        href={profileUrls.safeLabUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => setIsProfileMenuOpen(false)}
                                        className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors group cursor-pointer"
                                    >
                                        <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                                            <ExternalLink className="w-4 h-4" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                                    Official Lab / Webpage
                                                </span>
                                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 font-semibold">
                                                    Direct
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                {profileUrls.primaryUrl.replace(/^https?:\/\//, '')}
                                            </p>
                                        </div>
                                    </a>
                                )}

                                <a
                                    href={profileUrls.scholarUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setIsProfileMenuOpen(false)}
                                    className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors group cursor-pointer"
                                >
                                    <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                                        <GraduationCap className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-amber-600 dark:group-hover:text-amber-400">
                                                Google Scholar Profile
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Search Google Scholar for this researcher
                                        </p>
                                    </div>
                                </a>

                                <a
                                    href={profileUrls.googleSearchUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setIsProfileMenuOpen(false)}
                                    className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors group cursor-pointer"
                                >
                                    <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0 mt-0.5">
                                        <Search className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white">
                                            University Faculty Search
                                        </span>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Find official faculty office and directory page
                                        </p>
                                    </div>
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Direct Lab Site Pill when available */}
                    {profileUrls.hasDedicatedLabUrl && (
                        <a
                            href={profileUrls.safeLabUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-200 dark:border-emerald-800 rounded-xl transition-all shadow-2xs cursor-pointer"
                            title="Open lab website"
                        >
                            <span>Lab Site</span>
                            <ExternalLink className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        </a>
                    )}

                    <button
                        type="button"
                        onClick={() => {
                            if (onOpenGoogleScholar) {
                                onOpenGoogleScholar(scholarship);
                            } else {
                                window.open(`https://scholar.google.com/scholar?q=${encodeURIComponent(`${scholarship.professorName} ${scholarship.institution}`)}`, '_blank');
                            }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#1a73e8] dark:text-blue-400 bg-blue-50/90 dark:bg-blue-950/70 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-900 rounded-xl transition-all shadow-2xs cursor-pointer"
                        title="Search publications and citations on Google Scholar"
                    >
                        <GraduationCap className="w-3.5 h-3.5 text-[#4285F4]" />
                        <span>Google Scholar</span>
                    </button>
                </div>

                {/* Feedback & Draft Menu */}
                <div className="flex items-center gap-2">
                    {/* Thumbs Feedback */}
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <button
                            type="button"
                            onClick={() => onFeedback('good')}
                            title="Good match (refine search like this)"
                            className={`p-1.5 rounded-lg transition-colors ${
                                scholarship.feedback === 'good'
                                    ? 'bg-emerald-500 text-white'
                                    : 'text-slate-400 hover:text-emerald-600'
                            }`}
                        >
                            <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onFeedback('poor')}
                            title="Poor match (avoid similar)"
                            className={`p-1.5 rounded-lg transition-colors ${
                                scholarship.feedback === 'poor'
                                    ? 'bg-rose-500 text-white'
                                    : 'text-slate-400 hover:text-rose-600'
                            }`}
                        >
                            <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Actions: Mock Interview & Draft Document */}
                    <div className="flex items-center gap-2">
                        {onStartInterview && (
                            <button
                                type="button"
                                onClick={() => onStartInterview(scholarship)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 transition-all shadow-xs hover:scale-105 active:scale-95"
                                title="Practice Technical & Behavioral Interview with AI feedback"
                            >
                                <Mic className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                                <span className="hidden sm:inline">Mock Interview</span>
                            </button>
                        )}

                        {/* Draft Document Dropdown */}
                        <div className="relative" ref={menuRef}>
                            <button
                                type="button"
                                onClick={() => setIsMenuOpen(!isMenuOpen)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md shadow-blue-500/20 transition-all hover:scale-105 active:scale-95"
                            >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Draft Document</span>
                                <ChevronDown className="w-3 h-3" />
                            </button>

                        {isMenuOpen && (
                            <div className="absolute right-0 bottom-full mb-2 w-64 rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                                <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-700 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                    Select Document to Generate
                                </div>
                                {documentOptions.map((opt) => (
                                    <button
                                        key={opt.type}
                                        type="button"
                                        onClick={() => handleDraftClick(opt.type)}
                                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-between"
                                    >
                                        <span>{opt.label}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Authentic Academic Profile & Lab Hub Modal */}
            <ProfessorProfileModal
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
                scholarship={scholarship}
                onDraftDoc={onDraft}
                onOpenPapers={onOpenGoogleScholar}
                onStartInterview={onStartInterview}
            />

            {/* QA/QC 4-Gate Verification Audit Modal */}
            <QaqcAuditModal
                scholarship={scholarship}
                isOpen={isQaqcModalOpen}
                onClose={() => setIsQaqcModalOpen(false)}
            />
        </div>
    </div>
);
};
