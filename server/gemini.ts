import { GoogleGenAI } from '@google/genai';

export const MODEL_ID = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

export function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI {
  if (!hasGeminiKey()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export interface CitationLink {
  title: string;
  url: string;
}

export function extractCitations(steps: unknown): CitationLink[] {
  const seen = new Set<string>();
  const citations: CitationLink[] = [];
  if (!Array.isArray(steps)) return citations;

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typedStep = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (typedStep.type !== 'model_output' || !Array.isArray(typedStep.content)) continue;

    for (const block of typedStep.content) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
          seen.add(ann.url);
          let fallbackTitle = ann.url;
          try {
            fallbackTitle = new URL(ann.url).hostname.replace(/^www\./, '');
          } catch {
            // keep original url
          }
          citations.push({
            title: ann.title?.trim() || fallbackTitle,
            url: ann.url,
          });
        }
      }
    }
  }

  return citations.slice(0, 8);
}

export function formatGeminiError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (/API_KEY_INVALID|400.*key/i.test(raw)) {
    return 'The configured Gemini API key was rejected. Please verify it in Settings > Secrets.';
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return 'Permission denied by the Gemini API. Please check your key in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Gemini API rate limit or quota reached. Please wait a moment and try again.';
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return 'The requested Gemini model endpoint was not found. Please verify model configuration.';
  }
  return raw.length > 260 ? `${raw.slice(0, 260)}...` : raw;
}

export async function runWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      const isAuthOrConfig = /API_KEY_INVALID|PERMISSION_DENIED|not configured|NOT_FOUND/i.test(
        message
      );
      if (isAuthOrConfig || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
}): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await runWithRetry(() =>
    withTimeout(
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction: params.systemInstruction,
        input: params.input,
        generation_config: {
          thinking_level: params.thinkingLevel ?? 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      }),
      30000,
      'Structured generation'
    )
  );

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Model returned an empty structured response.');
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Failed to parse structured JSON output from the model.');
  }
}

export async function generateGroundedResearch(params: {
  systemInstruction: string;
  input: string;
}): Promise<{ text: string; citations: CitationLink[] }> {
  const ai = getGeminiClient();
  const interaction = await withTimeout(
    ai.interactions.create({
      model: MODEL_ID,
      system_instruction: params.systemInstruction,
      input: params.input,
      tools: [{ type: 'google_search' }],
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    }),
    12000,
    'Search grounding'
  );

  return {
    text: interaction.output_text?.trim() || '',
    citations: extractCitations(interaction.steps),
  };
}
