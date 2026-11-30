import React, { useEffect, useState } from 'react';
import { KeyRound, Sparkles, AlertTriangle, X, Loader2, CheckCircle2, ExternalLink } from 'lucide-react';
import { AI_KEY_CHANGED_EVENT, getApiKey, isAiEnabled, setApiKey, testApiKey } from '../services/aiClient';
import { getOpenAlexKey, setOpenAlexKey } from '../services/openAlexMatcher';

/**
 * Bar at the top of the app that says plainly whether AI is on,
 * plus the dialog where visitors add their own free Gemini key.
 */
export const AiStatusBar: React.FC = () => {
    const [aiOn, setAiOn] = useState<boolean>(isAiEnabled());
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const update = () => setAiOn(isAiEnabled());
        window.addEventListener(AI_KEY_CHANGED_EVENT, update);
        return () => window.removeEventListener(AI_KEY_CHANGED_EVENT, update);
    }, []);

    return (
        <>
            {aiOn ? (
                <div className="w-full flex items-center justify-center gap-2 px-4 py-1.5 text-xs bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-900">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI is on (Gemini, your key). Professor results come live from OpenAlex.</span>
                    <button type="button" onClick={() => setOpen(true)} className="underline font-semibold">AI settings</button>
                </div>
            ) : (
                <div role="status" className="w-full flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-b border-amber-300 dark:border-amber-800">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                        <strong>Demo mode – AI is off.</strong> CV review and drafts are simple templates. Professor search still uses real OpenAlex data.
                    </span>
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                    >
                        <KeyRound className="w-3.5 h-3.5" /> Turn on AI (free key)
                    </button>
                </div>
            )}
            {open && <AiSettingsDialog onClose={() => setOpen(false)} />}
        </>
    );
};

const AiSettingsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const [geminiKey, setGeminiKey] = useState(getApiKey());
    const [openAlexKey, setOpenAlexKeyState] = useState(getOpenAlexKey());
    const [checking, setChecking] = useState(false);
    const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

    const save = async () => {
        setOpenAlexKey(openAlexKey);
        if (!geminiKey.trim()) {
            setApiKey('');
            onClose();
            return;
        }
        setChecking(true);
        setResult(null);
        const check = await testApiKey(geminiKey);
        setChecking(false);
        setResult(check);
        if (check.ok) {
            setApiKey(geminiKey);
            setTimeout(onClose, 700);
        }
    };

    const remove = () => {
        setApiKey('');
        setGeminiKey('');
        setResult(null);
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="ai-settings-title">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
                <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
                    <h2 id="ai-settings-title" className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4" /> AI settings
                    </h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-4 space-y-4 text-sm text-slate-700 dark:text-slate-300">
                    <div>
                        <label htmlFor="gemini-key" className="block font-semibold text-slate-900 dark:text-white mb-1">Gemini API key</label>
                        <p className="text-xs mb-2">
                            Free from Google AI Studio. Turns on real CV review, AI ranking of professors, and email/SOP drafting.{' '}
                            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline inline-flex items-center gap-0.5">
                                Get a key <ExternalLink className="w-3 h-3" />
                            </a>
                        </p>
                        <input
                            id="gemini-key"
                            type="password"
                            autoComplete="off"
                            spellCheck={false}
                            value={geminiKey}
                            onChange={e => { setGeminiKey(e.target.value); setResult(null); }}
                            placeholder="AIza..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                        />
                    </div>

                    <div>
                        <label htmlFor="openalex-key" className="block font-semibold text-slate-900 dark:text-white mb-1">OpenAlex API key <span className="font-normal text-slate-500">(optional)</span></label>
                        <p className="text-xs mb-2">
                            Professor search works without it, but OpenAlex gives only a small free daily allowance. A free key raises it 10×.{' '}
                            <a href="https://openalex.org/settings/api" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline inline-flex items-center gap-0.5">
                                Get a key <ExternalLink className="w-3 h-3" />
                            </a>
                        </p>
                        <input
                            id="openalex-key"
                            type="password"
                            autoComplete="off"
                            spellCheck={false}
                            value={openAlexKey}
                            onChange={e => setOpenAlexKeyState(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs"
                        />
                    </div>

                    <p className="text-xs rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                        Your keys are stored only in this browser and are sent only to Google (Gemini) and OpenAlex. Your CV text is sent to Gemini when AI is on. Don't use this on a shared computer, or remove the key when done.
                    </p>

                    {result && (
                        <p className={`text-xs flex items-center gap-1.5 ${result.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400'}`}>
                            {result.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                            {result.message}
                        </p>
                    )}
                </div>

                <div className="flex items-center justify-between gap-2 p-4 border-t border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={remove} className="text-xs text-red-600 dark:text-red-400 hover:underline">
                        Remove Gemini key
                    </button>
                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={save}
                            disabled={checking}
                            className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 disabled:opacity-60 inline-flex items-center gap-1.5"
                        >
                            {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {checking ? 'Checking key…' : 'Save'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
