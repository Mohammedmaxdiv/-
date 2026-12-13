import type { ModelInfo, StreamEvent } from '@/src/types';
import {
  buildAttachmentContextText,
  classifyProviderError,
  isCapacitorNativeApp,
  type AIProvider,
  type KeyTestResult,
  type ProviderSendOptions,
} from '@/src/providers/base';

export const GEMINI_MODELS: ModelInfo[] = [
  {
    id: 'gemini-4-hydrogen',
    providerId: 'gemini',
    name: 'Gemini 4 Hydrogen',
    contextWindowTokens: 1_000_000,
    supportsStreaming: true,
    supportsVision: true,
    phaseAvailable: true,
    descriptionAr: 'سريع ومتوازن للمحادثات اليومية والملفات',
    descriptionEn: 'Fast & balanced for daily chat and document analysis',
  },
  {
    id: 'gemini-4-neon',
    providerId: 'gemini',
    name: 'Gemini 4 Neon',
    contextWindowTokens: 1_000_000,
    supportsStreaming: true,
    supportsVision: true,
    phaseAvailable: true,
    descriptionAr: 'استدلال متقدم والبرمجة المعقدة',
    descriptionEn: 'Advanced reasoning, STEM, and complex coding',
  },
  {
    id: 'gemini-4-carbon',
    providerId: 'gemini',
    name: 'Gemini 4 Carbon',
    contextWindowTokens: 1_000_000,
    supportsStreaming: true,
    supportsVision: true,
    phaseAvailable: true,
    descriptionAr: 'عمق تحليلي فائق للهندسة المعمارية والتدقيق',
    descriptionEn: 'Deep analytical reasoning & architecture auditing',
  },
  {
    id: 'gemini-3.5-flash-lite',
    providerId: 'gemini',
    name: 'Gemini 3.5 Flash Lite',
    contextWindowTokens: 1_000_000,
    supportsStreaming: true,
    supportsVision: true,
    phaseAvailable: true,
    descriptionAr: 'خفيف الوزن واقتصادي للاستجابات الفورية',
    descriptionEn: 'Lightweight & economical for rapid responses',
  },
];

function serializeMessagesForGemini(options: ProviderSendOptions) {
  const attachmentText = buildAttachmentContextText(options.attachedFiles);
  const imageAttachments = options.attachedFiles.filter(
    (f) => f.category === 'image' && f.imageDataUrl && !f.name.toLowerCase().endsWith('.svg')
  );

  const history = options.messages
    .filter((m) => m.role !== 'system' && !m.isError)
    .map((m, idx, arr) => {
      const isLastUser = idx === arr.length - 1 && m.role === 'user';
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

      let text = m.content;
      if (isLastUser && attachmentText) {
        text = `${text}\n\n${attachmentText}`.trim();
      }
      if (text) {
        parts.push({ text });
      }
      if (isLastUser && imageAttachments.length > 0) {
        for (const img of imageAttachments) {
          const commaIdx = img.imageDataUrl!.indexOf(',');
          if (commaIdx > -1) {
            const base64 = img.imageDataUrl!.slice(commaIdx + 1);
            parts.push({
              inlineData: {
                mimeType: img.mimeType || 'image/png',
                data: base64,
              },
            });
          }
        }
      }

      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

  const systemMessages = options.messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content);
  const fullSystemInstruction = [options.systemPrompt, ...systemMessages]
    .filter(Boolean)
    .join('\n\n');

  return { history, fullSystemInstruction };
}

export class GeminiProvider implements AIProvider {
  readonly id = 'gemini' as const;
  readonly displayName = 'Google Gemini';
  readonly models = GEMINI_MODELS;

  async *streamChat(options: ProviderSendOptions): AsyncGenerator<StreamEvent, void, unknown> {
    const { history, fullSystemInstruction } = serializeMessagesForGemini(options);

    // Direct REST streaming for standalone Capacitor Android APK (no local Node server)
    if (isCapacitorNativeApp() && options.apiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        options.modelId
      )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(options.apiKey)}`;

      const body: Record<string, unknown> = { contents: history };
      if (fullSystemInstruction) {
        body.systemInstruction = { parts: [{ text: fullSystemInstruction }] };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: options.signal,
      });

      if (!res.ok) {
        const errText = await res.text();
        const kind = classifyProviderError(res.status, errText);
        yield { type: 'error', error: errText || `HTTP ${res.status}`, errorCode: kind };
        return;
      }

      yield* readSseStream(res, (jsonText) => {
        try {
          const parsed = JSON.parse(jsonText);
          const candidates = parsed?.candidates;
          const parts = candidates?.[0]?.content?.parts;
          if (Array.isArray(parts)) {
            return parts.map((p: { text?: string }) => p.text ?? '').join('');
          }
          return '';
        } catch {
          return '';
        }
      });
      yield { type: 'done' };
      return;
    }

    // Web / Express server-side proxy using @google/genai SDK
    const res = await fetch('/api/ai/gemini/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options.apiKey ? { 'X-Provider-Api-Key': options.apiKey } : {}),
      },
      body: JSON.stringify({
        model: options.modelId,
        contents: history,
        systemInstruction: fullSystemInstruction || undefined,
        useServerFallback: Boolean(options.useServerFallback),
      }),
      signal: options.signal,
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        msg = errJson.error || msg;
      } catch {
        msg = (await res.text()) || msg;
      }
      const kind = classifyProviderError(res.status, msg);
      yield { type: 'error', error: msg, errorCode: kind };
      return;
    }

    yield* readServerSseEvents(res);
  }

  async testKey(apiKey: string): Promise<KeyTestResult> {
    try {
      if (isCapacitorNativeApp()) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
        );
        if (res.ok) {
          return { valid: true, status: 'valid', message: 'Connected to Gemini API' };
        }
        const errText = await res.text();
        const kind = classifyProviderError(res.status, errText);
        if (kind === 'QUOTA_EXCEEDED') {
          return { valid: false, status: 'quota_exceeded', message: 'Quota exceeded (429)' };
        }
        if (kind === 'INVALID_KEY') {
          return { valid: false, status: 'invalid', message: 'Invalid Gemini API key' };
        }
        return { valid: false, status: 'error', message: errText || `HTTP ${res.status}` };
      }

      const res = await fetch('/api/ai/gemini/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Provider-Api-Key': apiKey,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      return data as KeyTestResult;
    } catch (err) {
      return {
        valid: false,
        status: 'error',
        message: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}

export async function* readSseStream(
  res: Response,
  extractText: (dataPayload: string) => string
): AsyncGenerator<StreamEvent, void, unknown> {
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      const text = extractText(payload);
      if (text) {
        yield { type: 'delta', text };
      }
    }
  }
}

export async function* readServerSseEvents(res: Response): AsyncGenerator<StreamEvent, void, unknown> {
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      try {
        const evt = JSON.parse(payload) as StreamEvent;
        yield evt;
      } catch {
        // Ignore malformed partial SSE line
      }
    }
  }
}
