import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function extractErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; statusCode?: number; message?: string };
    const status = anyErr.status ?? anyErr.statusCode ?? 500;
    const message = anyErr.message ?? 'Upstream provider error';
    return { status, message };
  }
  return { status: 500, message: String(err || 'Unknown error') };
}

function classifyServerError(status: number, message: string): string {
  const lower = message.toLowerCase();
  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return 'QUOTA_EXCEEDED';
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return 'INVALID_KEY';
  }
  if (status === 400 || status === 404 || status === 422) {
    return 'BAD_REQUEST';
  }
  return 'PROVIDER_ERROR';
}

function writeSse(res: Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export function createServerApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiServerKeyAvailable: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/ai/gemini/test', async (req: Request, res: Response) => {
    const headerKey = req.header('X-Provider-Api-Key')?.trim();
    if (!headerKey) {
      res.status(400).json({ valid: false, status: 'invalid', message: 'API key is required.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: headerKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      await ai.models.list({ config: { pageSize: 1 } });
      res.json({ valid: true, status: 'valid', message: 'Connected to Gemini API.' });
    } catch (err) {
      const { status, message } = extractErrorStatusAndMessage(err);
      const kind = classifyServerError(status, message);
      if (kind === 'QUOTA_EXCEEDED') {
        res.json({ valid: false, status: 'quota_exceeded', message });
        return;
      }
      if (kind === 'INVALID_KEY') {
        res.json({ valid: false, status: 'invalid', message });
        return;
      }
      res.json({ valid: false, status: 'error', message });
    }
  });

  app.post('/api/ai/gemini/stream', async (req: Request, res: Response) => {
    const headerKey = req.header('X-Provider-Api-Key')?.trim();
    const { model, contents, systemInstruction, useServerFallback } = req.body as {
      model?: string;
      contents?: unknown;
      systemInstruction?: string;
      useServerFallback?: boolean;
    };

    const resolvedKey = headerKey || (useServerFallback ? process.env.GEMINI_API_KEY : undefined);
    if (!resolvedKey) {
      res.status(401).json({
        error: 'No Gemini API key provided.',
        errorCode: 'INVALID_KEY',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(': connected\n\n');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const ai = new GoogleGenAI({
        apiKey: resolvedKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const targetModel = model || 'gemini-4-hydrogen';
      const config: Record<string, unknown> = {};
      if (systemInstruction) config.systemInstruction = systemInstruction;
      if (targetModel === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const stream = await ai.models.generateContentStream({
        model: targetModel,
        contents: contents as Parameters<typeof ai.models.generateContentStream>[0]['contents'],
        config: Object.keys(config).length > 0 ? config : undefined,
      });

      for await (const chunk of stream) {
        if (abortController.signal.aborted) break;
        const c = chunk as GenerateContentResponse;
        if (c.text) {
          writeSse(res, { type: 'delta', text: c.text });
        }
      }
      if (!abortController.signal.aborted) {
        writeSse(res, { type: 'done' });
      }
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const { status, message } = extractErrorStatusAndMessage(err);
      const errorCode = classifyServerError(status, message);
      writeSse(res, { type: 'error', error: message, errorCode });
      res.end();
    }
  });

  app.post('/api/ai/grok/test', async (req: Request, res: Response) => {
    const headerKey = req.header('X-Provider-Api-Key')?.trim();
    if (!headerKey) {
      res.status(400).json({ valid: false, status: 'invalid', message: 'API key is required.' });
      return;
    }

    try {
      const upstream = await fetch('https://api.x.ai/v1/models', {
        headers: { Authorization: `Bearer ${headerKey}` },
      });
      if (upstream.ok) {
        res.json({ valid: true, status: 'valid', message: 'Connected to xAI Grok API.' });
        return;
      }
      const errText = await upstream.text();
      const kind = classifyServerError(upstream.status, errText);
      if (kind === 'QUOTA_EXCEEDED') {
        res.json({ valid: false, status: 'quota_exceeded', message: errText || 'Quota exceeded' });
        return;
      }
      if (kind === 'INVALID_KEY') {
        res.json({ valid: false, status: 'invalid', message: errText || 'Invalid xAI key' });
        return;
      }
      res.json({ valid: false, status: 'error', message: errText || `HTTP ${upstream.status}` });
    } catch (err) {
      res.json({
        valid: false,
        status: 'error',
        message: err instanceof Error ? err.message : 'Network error',
      });
    }
  });

  app.post('/api/ai/grok/stream', async (req: Request, res: Response) => {
    const headerKey = req.header('X-Provider-Api-Key')?.trim();
    if (!headerKey) {
      res.status(401).json({ error: 'No Grok API key provided.', errorCode: 'INVALID_KEY' });
      return;
    }

    const { model, messages } = req.body as { model?: string; messages?: unknown[] };

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(': connected\n\n');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const upstream = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${headerKey}`,
        },
        body: JSON.stringify({
          model: model || 'grok-4',
          messages: messages ?? [],
          stream: true,
        }),
        signal: abortController.signal,
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        const errorCode = classifyServerError(upstream.status, errText);
        writeSse(res, { type: 'error', error: errText || `HTTP ${upstream.status}`, errorCode });
        res.end();
        return;
      }

      const reader = upstream.body?.getReader();
      if (reader) {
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
            try {
              const parsed = JSON.parse(payload);
              const deltaText = parsed?.choices?.[0]?.delta?.content;
              if (deltaText) {
                writeSse(res, { type: 'delta', text: deltaText });
              }
            } catch {
              // Ignore partial JSON chunk
            }
          }
        }
      }

      writeSse(res, { type: 'done' });
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const { status, message } = extractErrorStatusAndMessage(err);
      writeSse(res, {
        type: 'error',
        error: message,
        errorCode: classifyServerError(status, message),
      });
      res.end();
    }
  });

  return app;
}

async function startServer() {
  const app = createServerApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AetherNet AI server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start server only when executed directly (allows tests to import createServerApp cleanly)
const isDirectRun = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  void startServer();
}
