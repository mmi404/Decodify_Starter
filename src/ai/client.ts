/**
 * Optional reference client for FreeLLMAPI or any OpenAI-compatible `/v1` gateway.
 *
 * The default target is FreeLLMAPI (https://freellmapi.co) at
 * `http://localhost:3001/v1`, or any OpenAI-compatible endpoint set via
 * `.env.local`. Signal FM (`src/ai/dj.ts`) calls this through the Vite `/llm`
 * proxy; without a key or gateway the game stays on authored tape lines.
 *
 * OpenAI: put `OPENAI_API_KEY=...` in `.env.local` (no `VITE_` prefix). The Vite
 * dev proxy adds it server-side, so the key never reaches the browser bundle.
 * Never put an OpenAI key in a `VITE_*` variable or in `src/`.
 *
 * Rules for the optional AI track (see docs/AI.md):
 *   1. read the endpoint and key from env, never hardcode them;
 *   2. always keep a non-AI fallback;
 *   3. never await a model call inside the game loop.
 */

const DEFAULT_BASE_URL = '/llm/v1';
const DEFAULT_MODEL = 'auto';
const REQUEST_TIMEOUT_MS = 25_000;

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Sent as `reasoning_effort` when set (VITE_AI_REASONING_EFFORT). */
  reasoningEffort?: string;
  /** True only when VITE_AI_JSON_MODE=1: JSON calls send `response_format`. */
  jsonMode: boolean;
}

export interface AskOptions {
  /** Extra system instructions prepended to the prompt. */
  system?: string;
  /** Only sent when provided (some models reject non-default values). */
  temperature?: number;
  /** Per-call timeout in ms. Defaults to 25 s. */
  timeoutMs?: number;
  /** Request a JSON object reply (only honoured when VITE_AI_JSON_MODE=1). */
  json?: boolean;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatCompletion {
  choices?: Array<{ message?: { content?: string } }>;
}

function env(key: string): string | undefined {
  const value: unknown = import.meta.env?.[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function aiConfig(): AiConfig {
  return {
    baseUrl: env('VITE_AI_BASE_URL') ?? DEFAULT_BASE_URL,
    apiKey: env('VITE_AI_API_KEY') ?? '',
    model: env('VITE_AI_MODEL') ?? DEFAULT_MODEL,
    reasoningEffort: env('VITE_AI_REASONING_EFFORT'),
    jsonMode: env('VITE_AI_JSON_MODE') === '1',
  };
}

/**
 * Ask the gateway for plain text. Returns `null` for every failure (offline,
 * CORS, timeout, bad status, empty reply) so callers can fall back silently.
 */
export async function ask(prompt: string, options: AskOptions = {}): Promise<string | null> {
  const { baseUrl, apiKey, model, reasoningEffort, jsonMode } = aiConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);

  const messages: ChatMessage[] = [];
  if (options.system) messages.push({ role: 'system', content: options.system });
  messages.push({ role: 'user', content: prompt });

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        messages,
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        ...(options.json && jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const data = (await response.json()) as ChatCompletion;
    const text = data.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim() !== '' ? text.trim() : null;
  } catch (error) {
    console.debug('[ai] request failed', error instanceof Error ? error.name : 'unknown');
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Ask for JSON and validate it before returning. A bad or unexpected shape
 * yields `null`, never a crash and never an unvalidated object.
 */
export async function askJson<T>(
  prompt: string,
  guard: (value: unknown) => value is T,
  options: AskOptions = {},
): Promise<T | null> {
  const system = [options.system, 'Reply with valid JSON only. No markdown fences, no commentary.']
    .filter(Boolean)
    .join('\n');

  const text = await ask(prompt, { ...options, system, json: true });
  if (!text) return null;

  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const value: unknown = JSON.parse(cleaned);
    return guard(value) ? value : null;
  } catch {
    return null;
  }
}

/** Dialogue helper: turn a plain-text reply into short, non-empty lines. */
export async function askLines(prompt: string, options: AskOptions = {}): Promise<string[] | null> {
  const text = await ask(prompt, options);
  if (!text) return null;

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*\d.\s]+/, '').trim())
    .filter(Boolean);

  return lines.length > 0 ? lines : null;
}
