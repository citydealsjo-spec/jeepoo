// Regression guard: speech-to-text must NOT force a language from the page
// language. On the English site, Arabic speech was sent with language=en and
// came back as random-script text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transcribeWithProvider, setVoiceEnv } from '../src/voice-server.js';

const audio = new Blob(['fake-audio-bytes'], { type: 'audio/webm' });

function fakeFetch(seen) {
  return async (_url, init) => {
    seen.form = init.body;
    return new Response(JSON.stringify({ text: 'مرحبا' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}

for (const provider of ['openai', 'groq']) {
  test(`${provider}: no forced language on an English page`, async () => {
    const seen = {};
    const env = { OPENAI_API_KEY: 'sk-test', GROQ_API_KEY: 'gsk-test' };
    setVoiceEnv(env);
    await transcribeWithProvider({ provider, audio, fileName: 'speech.webm', locale: 'en', env, fetchImpl: fakeFetch(seen) });
    assert.equal(seen.form.get('language'), null);
    assert.match(String(seen.form.get('prompt')), /[\u0600-\u06FF]/);
  });
}
