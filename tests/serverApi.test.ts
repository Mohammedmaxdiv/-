import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createServerApp } from '../server.ts';

test('Express server API routes enforce key validation and never leak server secrets', async () => {
  const app = createServerApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; geminiServerKeyAvailable: boolean };
    assert.equal(healthJson.ok, true);
    assert.equal(typeof healthJson.geminiServerKeyAvailable, 'boolean');
    assert.equal('GEMINI_API_KEY' in healthJson, false);

    const geminiTestRes = await fetch(`${baseUrl}/api/ai/gemini/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(geminiTestRes.status, 400);

    const geminiStreamRes = await fetch(`${baseUrl}/api/ai/gemini/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gemini-4-hydrogen', contents: [], useServerFallback: false }),
    });
    assert.equal(geminiStreamRes.status, 401);

    const grokStreamRes = await fetch(`${baseUrl}/api/ai/grok/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'grok-3', messages: [] }),
    });
    assert.equal(grokStreamRes.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
