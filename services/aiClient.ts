/**
 * Browser-side Gemini client ("bring your own key").
 *
 * GitHub Pages can only serve static files, so the Express server in server.ts
 * never runs there. Instead, each visitor pastes their own free Gemini API key.
 * The key is kept only in this browser's localStorage and is sent only to
 * Google's Gemini API (generativelanguage.googleapis.com).
 */

const STORAGE_KEY = 'scholarmatch_gemini_api_key';
export const AI_KEY_CHANGED_EVENT = 'scholarmatch-ai-key-changed';

// Tried in order. If a model is unavailable or rate-limited, the next one is used.
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 60000;

// Fallback when localStorage is blocked: the key lasts only for this page load.
let memoryKey = '';

export function getApiKey(): string {
    try {
        return (localStorage.getItem(STORAGE_KEY) || '').trim();
    } catch {
        return '';
    }
}

export function setApiKey(key: string): void {
    memoryKey = '';
    try {
        const clean = key.trim();
        if (clean) localStorage.setItem(STORAGE_KEY, clean);
        else localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Storage can be blocked (private mode); the key then lasts only for this page load.
        memoryKey = key.trim();
    }
    try {
        window.dispatchEvent(new Event(AI_KEY_CHANGED_EVENT));
    } catch {}
}

function currentKey(): string {
    return getApiKey() || memoryKey;
}

export function isAiEnabled(): boolean {
    return currentKey().length > 0;
}

export class AiError extends Error {
    constructor(message: string, public readonly status?: number) {
        super(message);
        this.name = 'AiError';
    }
}

interface GenerateOptions {
    /** JSON schema (Gemini OpenAPI subset). When set, the reply is parsed as JSON. */
    schema?: Record<string, unknown>;
    temperature?: number;
    systemInstruction?: string;
}

/** Pull the text out of a Gemini generateContent response. */
export function extractText(data: any): string {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
}

/** Parse JSON even if the model wrapped it in ```json fences. */
export function parseJsonLoose<T>(text: string): T {
    const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    return JSON.parse(trimmed) as T;
}

async function callModel(model: string, prompt: string, opts: GenerateOptions, key: string): Promise<string> {
    const body: Record<string, unknown> = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
            temperature: opts.temperature ?? 0.4,
            ...(opts.schema ? { responseMimeType: 'application/json', responseSchema: opts.schema } : {}),
        },
    };
    if (opts.systemInstruction) {
        body.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const res = await fetch(`${API_BASE}/${model}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(body),
            signal: controller.signal,
        });
        if (!res.ok) {
            let detail = '';
            try {
                const err = await res.json();
                detail = err?.error?.message || '';
            } catch {}
            throw new AiError(detail || `Gemini returned HTTP ${res.status}`, res.status);
        }
        const text = extractText(await res.json());
        if (!text) throw new AiError('Gemini returned an empty answer.');
        return text;
    } catch (err: any) {
        if (err?.name === 'AbortError') throw new AiError(`Gemini timed out after ${REQUEST_TIMEOUT_MS / 1000}s.`);
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Generate text with Gemini, trying each model in GEMINI_MODELS.
 * Bad keys (400/401/403) fail immediately; they won't work on any model.
 */
export async function generateText(prompt: string, opts: GenerateOptions = {}): Promise<string> {
    const key = currentKey();
    if (!key) throw new AiError('No Gemini API key set. Add one in AI settings.');

    let lastError: unknown = null;
    for (const model of GEMINI_MODELS) {
        try {
            return await callModel(model, prompt, opts, key);
        } catch (err) {
            lastError = err;
            const status = err instanceof AiError ? err.status : undefined;
            if (status === 400 || status === 401 || status === 403) {
                // 400 on a bad key reads "API key not valid"; any other 400 is a request problem
                // that the next model may also hit, so stop either way.
                throw err;
            }
        }
    }
    throw lastError instanceof Error ? lastError : new AiError('All Gemini models failed.');
}

export async function generateJson<T>(prompt: string, schema: Record<string, unknown>, opts: Omit<GenerateOptions, 'schema'> = {}): Promise<T> {
    const text = await generateText(prompt, { ...opts, schema });
    return parseJsonLoose<T>(text);
}

/** Cheap call used by the settings dialog to check a key before saving it. */
export async function testApiKey(key: string): Promise<{ ok: boolean; message: string }> {
    const clean = key.trim();
    if (!clean) return { ok: false, message: 'Paste a key first.' };
    try {
        await callModel(GEMINI_MODELS[GEMINI_MODELS.length - 1], 'Reply with the single word: ok', { temperature: 0 }, clean);
        return { ok: true, message: 'Key works.' };
    } catch (err: any) {
        return { ok: false, message: err?.message || 'Key check failed.' };
    }
}
