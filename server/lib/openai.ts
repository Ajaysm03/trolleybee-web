/**
 * Minimal OpenAI client shared by AI features, receipt scanning and item translation.
 * Only the server ever sees OPENAI_API_KEY.
 */
import { HttpError } from './http.js';

export const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

export function isOpenAIConfigured() {
  return !!process.env.OPENAI_API_KEY;
}

type ChatMessage =
  | { role: 'system' | 'user' | 'assistant'; content: string }
  | { role: 'user'; content: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } }> };

/**
 * Calls the Chat Completions API and returns the assistant's text.
 * With `json: true` the model is asked for a JSON object and the parsed object is returned.
 */
export async function chat(opts: {
  messages: ChatMessage[];
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<any> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new HttpError(503, 'AI features are not set up yet (missing OPENAI_API_KEY).');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 45_000);
  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: opts.messages,
        temperature: opts.temperature ?? 0.3,
        max_tokens: opts.maxTokens ?? 1500,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
  } catch (err: any) {
    throw new HttpError(502, err?.name === 'AbortError' ? 'The AI took too long to answer. Please try again.' : 'Could not reach the AI service.');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error(`[openai] ${res.status}: ${detail.slice(0, 500)}`);
    if (res.status === 429) throw new HttpError(429, 'The AI service is busy. Please try again in a minute.');
    throw new HttpError(502, 'The AI service returned an error.');
  }

  const data = await res.json();
  const text: string = data?.choices?.[0]?.message?.content ?? '';
  if (!opts.json) return text;
  try {
    return JSON.parse(text);
  } catch {
    console.error('[openai] invalid JSON from model:', text.slice(0, 300));
    throw new HttpError(502, 'The AI returned an unreadable answer. Please try again.');
  }
}
