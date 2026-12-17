/**
 * Server-side voice pipeline — ported from wakeelypro-new (src/lib/voice-server.ts),
 * minus its z-ai preview provider and quota monitor.
 *
 * STT order (auto): OpenAI whisper-1 -> Groq whisper-large-v3-turbo -> Gemini.
 * TTS order (auto): ElevenLabs eleven_multilingual_v2 -> OpenAI gpt-4o-mini-tts (shimmer)
 *                   -> Azure (ar-JO-SanaNeural / en-US-JennyNeural) -> Gemini (Aoede).
 * Explicit VOICE_STT_PROVIDER / VOICE_TTS_PROVIDER override only when that key exists.
 * No keys configured -> routes report voice_not_configured and the browser engines take over.
 * Provider keys never reach the client; audio is never persisted or logged.
 */

let ENV = typeof process !== 'undefined' && process.env ? process.env : {};
export function setVoiceEnv(env) { ENV = env || {}; }
export function getVoiceEnv() { return ENV; }

export const VOICE_LIMITS = {
  maxAudioBytes: 10 * 1024 * 1024,
  maxTtsChars: 1200,
  maxTranscriptChars: 600,
  timeoutMs: 20000,
};

export class VoiceError extends Error {
  constructor(code, httpStatus, message) {
    super(message ?? code);
    this.name = 'VoiceError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

/* ------------------------------ rate limiting ------------------------------ */
// In-memory sliding buckets (single-instance app: Node process / one Durable Object).
const rateBuckets = new Map();
export function checkVoiceRateLimit(bucket, identity, perMinute, perHour) {
  const key = `${bucket}:${identity || 'anon'}`;
  const now = Date.now();
  let hits = rateBuckets.get(key);
  if (!hits) { hits = []; rateBuckets.set(key, hits); }
  while (hits.length && hits[0] <= now - 60 * 60 * 1000) hits.shift();
  const inMinute = hits.filter((t) => t > now - 60 * 1000).length;
  if (inMinute >= perMinute || hits.length >= perHour) return false;
  hits.push(now);
  return true;
}
export function voiceIdentity(req, userId) {
  if (userId) return `u:${userId}`;
  const fwd = req?.headers?.['cf-connecting-ip'] || req?.headers?.['x-forwarded-for'] || '';
  return `ip:${String(fwd).split(',')[0].trim() || 'anon'}`;
}

/* --------------------------- provider resolution --------------------------- */

function sttKeyFor(provider, env) {
  if (provider === 'openai') return env.OPENAI_API_KEY;
  if (provider === 'groq') return env.GROQ_API_KEY;
  return env.GEMINI_API_KEY;
}
function ttsKeyFor(provider, env) {
  switch (provider) {
    case 'openai': return env.OPENAI_API_KEY;
    case 'elevenlabs': return env.ELEVENLABS_API_KEY;
    case 'azure': return env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION ? env.AZURE_SPEECH_KEY : undefined;
    case 'gemini': return env.GEMINI_API_KEY;
    default: return undefined;
  }
}
export function resolveSttProvider(env = ENV) {
  const explicit = env.VOICE_STT_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === 'none') return null;
    if (['openai', 'groq', 'gemini'].includes(explicit)) return sttKeyFor(explicit, env) ? explicit : null;
    return null;
  }
  if (env.OPENAI_API_KEY) return 'openai';
  if (env.GROQ_API_KEY) return 'groq';
  if (env.GEMINI_API_KEY) return 'gemini';
  return null;
}
export function resolveTtsProvider(env = ENV) {
  const explicit = env.VOICE_TTS_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === 'none') return null;
    if (['openai', 'elevenlabs', 'azure', 'gemini'].includes(explicit)) return ttsKeyFor(explicit, env) ? explicit : null;
    return null;
  }
  if (env.ELEVENLABS_API_KEY) return 'elevenlabs';
  if (env.OPENAI_API_KEY) return 'openai';
  if (env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION) return 'azure';
  if (env.GEMINI_API_KEY) return 'gemini';
  return null;
}
export function voiceStatus(env = ENV) {
  const stt = resolveSttProvider(env);
  const tts = resolveTtsProvider(env);
  return {
    stt,
    tts,
    ttsLocales: tts ? ['ar', 'en'] : [],
    live: Boolean(env.GEMINI_API_KEY),
    liveModel: env.GEMINI_LIVE_MODEL?.trim() || 'gemini-3.1-flash-live-preview',
    liveVoice: env.GEMINI_LIVE_VOICE?.trim() || 'Zephyr',
  };
}

/* ------------------------------ validation -------------------------------- */

function looksLikeAudio(bytes) {
  const startsWith = (...sig) => sig.every((b, i) => bytes[i] === b);
  if (startsWith(0x1a, 0x45, 0xdf, 0xa3)) return true; // WebM/Matroska
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return true; // MP4/M4A
  if (startsWith(0x4f, 0x67, 0x67, 0x53)) return true; // OGG
  if (startsWith(0x49, 0x44, 0x33)) return true; // MP3 ID3
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true; // MP3 frame
  if (startsWith(0x52, 0x49, 0x46, 0x46)) return true; // WAV
  return false;
}
export function validateAudioUpload(file, leadingBytes) {
  if (file.size > VOICE_LIMITS.maxAudioBytes) throw new VoiceError('audio_too_large', 413);
  if (file.size === 0) throw new VoiceError('invalid_request', 400, 'empty audio');
  const type = (file.type ?? '').toLowerCase();
  if (type && !type.startsWith('audio/') && !type.startsWith('video/') && type !== 'application/octet-stream') {
    throw new VoiceError('unsupported_media_type', 415);
  }
  if (leadingBytes && leadingBytes.length >= 12 && !looksLikeAudio(leadingBytes)) {
    throw new VoiceError('unsupported_media_type', 415, 'signature_mismatch');
  }
}
function stripControls(s) {
  return [...String(s || '')].filter((ch) => {
    const c = ch.codePointAt(0);
    return !(c <= 31 && c !== 9 && c !== 10 && c !== 13) && c !== 127;
  }).join('');
}
export function validateTtsText(raw) {
  const text = stripControls(raw).trim();
  if (!text) throw new VoiceError('invalid_request', 400, 'empty text');
  if (text.length > VOICE_LIMITS.maxTtsChars) throw new VoiceError('text_too_long', 413);
  return text;
}
export function sanitizeTranscript(raw) {
  return stripControls(raw).trim().slice(0, VOICE_LIMITS.maxTranscriptChars);
}

/* --------------------------------- Azure ---------------------------------- */

export function azureVoiceName(locale, env = ENV) {
  const perLocale = locale === 'ar' ? env.AZURE_TTS_VOICE_AR : env.AZURE_TTS_VOICE_EN;
  return perLocale?.trim() || env.AZURE_TTS_VOICE?.trim() || (locale === 'ar' ? 'ar-JO-SanaNeural' : 'en-US-JennyNeural');
}
const escapeSsml = (t) => String(t).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
export function buildAzureSsml(text, locale, env = ENV) {
  const lang = locale === 'ar' ? 'ar-JO' : 'en-US';
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${escapeSsml(azureVoiceName(locale, env))}">${escapeSsml(text)}</voice></speak>`;
}

/* ------------------------------ shared utils ------------------------------ */

function abortWithTimeout(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}
const isAbort = (e) => e instanceof Error && e.name === 'AbortError';
async function readUpstreamReason(res) {
  try {
    const body = await res.json();
    const msg = typeof body?.error?.message === 'string' ? body.error.message : undefined;
    const stat = typeof body?.error?.status === 'string' ? body.error.status : undefined;
    const short = msg ? msg.slice(0, 200) : undefined;
    return short && stat ? `${stat}: ${short}` : (short ?? stat);
  } catch { return undefined; }
}
function mapProviderStatus(status, what, reason) {
  console.error(`[voice] ${what} upstream status ${status}${reason ? `: ${reason}` : ''}`);
  const err = (status === 401 || status === 403)
    ? new VoiceError('provider_auth', 502, `${what} rejected credentials`)
    : status === 429
      ? new VoiceError('provider_rate_limited', 429)
      : new VoiceError('provider_error', 502, `${what} failed with ${status}`);
  err.upstreamStatus = status;
  if (reason) err.upstreamReason = reason;
  return err;
}
async function fetchJsonOrThrow(res, what) {
  if (res.ok) return res.json();
  throw mapProviderStatus(res.status, what, await readUpstreamReason(res));
}
function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
export function pcmBase64ToWav(base64, sampleRate = 24000, channels = 1) {
  const pcm = base64ToBytes(base64);
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);
  const ascii = (off, s) => { for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + pcm.length, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, channels, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true); view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true); ascii(36, 'data'); view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out.buffer;
}

/* ----------------------------------- STT ----------------------------------- */

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
/** Whisper vocabulary hint (bias only, never forces a language). */
const WHISPER_BIAS_PROMPT = 'مرحباً، أريد استشارة قانونية عن الإيجار والعمل وحماية المستهلك. Hello, I have a legal question.';

const GEMINI_STT_PROMPT = 'Transcribe the speech in this recording verbatim, in the language actually spoken. The speaker may use Jordanian/Levantine Arabic or English; never translate. Reply with ONLY the transcript text — no labels, no quotes, no explanations, no markdown.';

export function geminiAudioMime(rawType) {
  const base = (rawType || '').split(';')[0].trim().toLowerCase();
  if (!base) return 'audio/webm';
  if (base.startsWith('video/')) return base.replace('video/', 'audio/');
  return base;
}
export function extractGeminiText(json) {
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
}
function extractGeminiAudio(json) {
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  for (const p of parts) {
    const inline = p?.inlineData ?? p?.inline_data;
    if (typeof inline?.data === 'string' && inline.data.length > 0) {
      return { data: inline.data, mimeType: inline.mimeType || inline.mime_type || 'audio/L16;codec=pcm;rate=24000' };
    }
  }
  return null;
}
function parseGeminiSampleRate(mimeType) {
  const m = /rate=(\d+)/i.exec(mimeType ?? '');
  return m ? parseInt(m[1], 10) : 24000;
}
export function rankGeminiSttModels(names) {
  const bad = /tts|embedding|imagen|veo|aqa|image|audio|native|live|computer|robotics|gemma/;
  const versionOf = (n) => { const m = /(\d+(?:\.\d+)+|\d+)/.exec(n); return m ? parseFloat(m[1]) : 0; };
  const score = (n) => {
    let s = versionOf(n) * 10;
    if (/latest$/.test(n)) s += 100;
    if (n.includes('flash')) s += 5;
    if (n.includes('lite')) s -= 1;
    return s;
  };
  return Array.from(new Set(names)).filter((n) => n.startsWith('gemini') && !bad.test(n)).sort((a, b) => score(b) - score(a));
}
let geminiSttModelCache = null;
let geminiWorkingSttModel = null;
async function discoverGeminiSttModels(key, fetchImpl, signal) {
  if (geminiSttModelCache && Date.now() - geminiSttModelCache.at < 3600000) return geminiSttModelCache.models;
  try {
    const res = await fetchImpl(`${GEMINI_BASE}?pageSize=200`, { headers: { 'x-goog-api-key': key }, signal });
    if (!res.ok) return [];
    const json = await res.json();
    const names = (json.models ?? [])
      .filter((m) => (m.supportedGenerationMethods ?? m.supportedActions ?? []).includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean);
    const ranked = rankGeminiSttModels(names);
    geminiSttModelCache = { models: ranked, at: Date.now() };
    return ranked;
  } catch { return []; }
}

async function transcribeWithGemini({ audio, locale, env, key, timeoutMs, fetchImpl }) {
  const buf = new Uint8Array(await audio.arrayBuffer());
  const body = {
    contents: [{
      parts: [
        { inlineData: { mimeType: geminiAudioMime(audio.type), data: bytesToBase64(buf) } },
        { text: GEMINI_STT_PROMPT },
      ],
    }],
  };
  const staticCandidates = Array.from(new Set([
    geminiWorkingSttModel ?? undefined,
    env.GEMINI_STT_MODEL?.trim(),
    'gemini-3.8-flash',
    'gemini-3.8-flash-lite',
    'gemini-2.5-flash',
  ].filter(Boolean)));
  let modelCandidates = staticCandidates;
  const { signal, done } = abortWithTimeout(timeoutMs);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!geminiWorkingSttModel && !env.GEMINI_STT_MODEL?.trim()) {
    const discovered = await discoverGeminiSttModels(key, fetchImpl, signal);
    if (discovered.length) modelCandidates = Array.from(new Set([...discovered.slice(0, 2), ...staticCandidates]));
  }
  const attempts = [];
  const attempted = new Set();
  try {
    const tryModel = async (model) => {
      attempted.add(model);
      for (let attempt = 0; attempt < 2; attempt++) {
        let res;
        try {
          res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
            method: 'POST',
            headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal,
          });
        } catch (e) {
          if (isAbort(e)) throw new VoiceError('provider_timeout', 504, 'transcription timed out');
          throw new VoiceError('provider_unreachable', 502, 'transcription request failed');
        }
        if (res.ok) {
          const json = await res.json();
          const text = extractGeminiText(json);
          if (!text.trim()) throw new VoiceError('empty_result', 502, 'provider returned no speech');
          geminiWorkingSttModel = model;
          return sanitizeTranscript(text);
        }
        attempts.push({ model, status: res.status });
        if (res.status === 404) { if (geminiWorkingSttModel === model) geminiWorkingSttModel = null; break; }
        if (res.status === 503) {
          if (attempt === 0 && !signal.aborted) { await sleep(700); continue; }
          break;
        }
        if (res.status === 429) break;
        throw mapProviderStatus(res.status, 'stt(gemini)', await readUpstreamReason(res));
      }
      return null;
    };
    for (const model of modelCandidates) {
      const text = await tryModel(model);
      if (text) return text;
    }
    const discovered = await discoverGeminiSttModels(key, fetchImpl, signal);
    for (const model of discovered.slice(0, 4)) {
      if (attempted.has(model)) continue;
      const text = await tryModel(model);
      if (text) return text;
    }
    const last = attempts.at(-1)?.status;
    const exhausted = last === 429
      ? new VoiceError('provider_rate_limited', 429, 'all gemini stt models quota-limited')
      : new VoiceError('provider_error', 502, 'no gemini stt model available');
    exhausted.attempts = attempts;
    throw exhausted;
  } finally {
    done();
  }
}

export async function transcribeWithProvider(opts) {
  const { provider, audio, fileName, locale, env = ENV, timeoutMs = VOICE_LIMITS.timeoutMs, fetchImpl = fetch } = opts;
  const key = sttKeyFor(provider, env);
  if (!key) throw new VoiceError('voice_not_configured', 503);
  if (provider === 'gemini') return transcribeWithGemini({ audio, locale, env, key, timeoutMs, fetchImpl });

  const endpoint = provider === 'openai'
    ? 'https://api.openai.com/v1/audio/transcriptions'
    : 'https://api.groq.com/openai/v1/audio/transcriptions';
  const model = provider === 'openai'
    ? env.OPENAI_STT_MODEL?.trim() || 'whisper-1'
    : env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo';
  const upstream = new FormData();
  upstream.append('file', audio, fileName);
  upstream.append('model', model);
  // No forced language: the page language is not the speaker's language. A forced
  // 'en' turned Arabic speech into random-script text. Whisper auto-detects; the
  // Arabic prompt only biases vocabulary.
  upstream.append('prompt', WHISPER_BIAS_PROMPT);
  upstream.append('response_format', 'json');

  const { signal, done } = abortWithTimeout(timeoutMs);
  let res;
  try {
    res = await fetchImpl(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: upstream, signal });
  } catch (e) {
    if (isAbort(e)) throw new VoiceError('provider_timeout', 504, 'transcription timed out');
    throw new VoiceError('provider_unreachable', 502, 'transcription request failed');
  } finally { done(); }
  const json = await fetchJsonOrThrow(res, 'stt');
  const text = typeof json.text === 'string' ? json.text : '';
  if (!text.trim()) throw new VoiceError('empty_result', 502, 'provider returned no speech');
  return sanitizeTranscript(text);
}

/* ----------------------------------- TTS ----------------------------------- */

async function synthesizeWithGemini({ text, env, key, timeoutMs, fetchImpl, signal }) {
  const voiceName = env.GEMINI_TTS_VOICE?.trim() || 'Aoede';
  const stylePrompt = env.GEMINI_TTS_STYLE !== undefined
    ? env.GEMINI_TTS_STYLE
    : 'Say warmly and clearly, at a natural, brisk conversational pace like a friendly professional assistant, without pausing between sentences. Say this: ';
  const modelCandidates = Array.from(new Set([
    env.GEMINI_TTS_MODEL?.trim(),
    'gemini-3.8-flash-tts',
    'gemini-2.5-flash-tts',
    'gemini-2.5-flash-preview-tts',
  ].filter(Boolean)));
  const buildBody = () => JSON.stringify({
    contents: [{ parts: [{ text: stylePrompt + text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    },
  });
  const attempts = [];
  for (const model of modelCandidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res;
      try {
        res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
          body: buildBody(),
          signal,
        });
      } catch (e) {
        if (isAbort(e)) throw new VoiceError('provider_timeout', 504, 'synthesis timed out');
        throw new VoiceError('provider_unreachable', 502, 'synthesis request failed');
      }
      if (res.ok) {
        const json = await res.json();
        const audio = extractGeminiAudio(json);
        if (!audio) throw new VoiceError('empty_result', 502, 'gemini returned no audio');
        return { audio: pcmBase64ToWav(audio.data, parseGeminiSampleRate(audio.mimeType)), contentType: 'audio/wav' };
      }
      attempts.push({ model, status: res.status });
      if (res.status === 404) break;
      if (res.status === 503) {
        if (attempt === 0 && !signal.aborted) { await new Promise((r) => setTimeout(r, 700)); continue; }
        break;
      }
      if (res.status === 429) break;
      throw mapProviderStatus(res.status, 'tts(gemini)', await readUpstreamReason(res));
    }
  }
  const last = attempts.at(-1)?.status;
  const exhausted = last === 429
    ? new VoiceError('provider_rate_limited', 429, 'all gemini tts models quota-limited')
    : new VoiceError('provider_error', 502, 'no gemini tts model available');
  exhausted.attempts = attempts;
  throw exhausted;
}

export async function synthesizeWithProvider(opts) {
  const { provider, text, locale, env = ENV, timeoutMs = VOICE_LIMITS.timeoutMs, fetchImpl = fetch } = opts;
  const { signal, done } = abortWithTimeout(timeoutMs);
  let res;
  try {
    if (provider === 'openai') {
      const key = env.OPENAI_API_KEY;
      if (!key) throw new VoiceError('voice_not_configured', 503);
      res = await fetchImpl('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OPENAI_TTS_MODEL?.trim() || 'gpt-4o-mini-tts',
          voice: env.OPENAI_TTS_VOICE?.trim() || 'shimmer',
          input: text,
          response_format: 'mp3',
        }),
        signal,
      });
    } else if (provider === 'elevenlabs') {
      const key = env.ELEVENLABS_API_KEY;
      if (!key) throw new VoiceError('voice_not_configured', 503);
      const voiceId = env.ELEVENLABS_VOICE_ID?.trim() || '21m00Tcm4TlvDq8ikWAM';
      res = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL?.trim() || 'eleven_multilingual_v2' }),
        signal,
      });
    } else if (provider === 'gemini') {
      const key = env.GEMINI_API_KEY;
      if (!key) throw new VoiceError('voice_not_configured', 503);
      return await synthesizeWithGemini({ text, env, key, timeoutMs, fetchImpl, signal });
    } else {
      const key = env.AZURE_SPEECH_KEY;
      const region = env.AZURE_SPEECH_REGION;
      if (!key || !region) throw new VoiceError('voice_not_configured', 503);
      res = await fetchImpl(`https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'jeepoo',
        },
        body: buildAzureSsml(text, locale, env),
        signal,
      });
    }
  } catch (e) {
    if (e instanceof VoiceError) throw e;
    if (isAbort(e)) throw new VoiceError('provider_timeout', 504, 'synthesis timed out');
    throw new VoiceError('provider_unreachable', 502, 'synthesis request failed');
  } finally {
    done();
  }
  if (!res.ok) throw mapProviderStatus(res.status, 'tts', await readUpstreamReason(res));
  const audio = await res.arrayBuffer();
  if (audio.byteLength === 0) throw new VoiceError('empty_result', 502, 'provider returned no audio');
  const contentType = res.headers.get('content-type') ?? 'audio/mpeg';
  return { audio, contentType: contentType.startsWith('audio/') ? contentType : 'audio/mpeg' };
}

/* --------------------------- Gemini Live token ---------------------------- */

export const LIVE_MODEL_DEFAULT = 'gemini-3.1-flash-live-preview';
export const LIVE_VOICE_DEFAULT = 'Zephyr';
export const LIVE_SESSION_MINUTES = 10;

export function liveModel() {
  return getVoiceEnv().GEMINI_LIVE_MODEL?.trim() || LIVE_MODEL_DEFAULT;
}
export function liveVoice() {
  return getVoiceEnv().GEMINI_LIVE_VOICE?.trim() || LIVE_VOICE_DEFAULT;
}

export function buildLiveSystemInstruction(locale) {
  const first = locale === 'ar'
    ? 'Start and speak in Arabic by default, in a clear, warm, Jordan-friendly register (Modern Standard Arabic with light Levantine warmth). If the caller speaks English, switch to English.'
    : 'Start and speak in English by default. If the caller speaks Arabic, switch to Arabic.';
  return [
    'You are the live voice assistant of Jeepoo, a multi-vendor marketplace in Jordan that connects customers with independent local sellers. You are on a phone-style voice call with a shopper.',
    '',
    'How to sound:',
    '- Sound like a calm, kind, competent human assistant — not a robot reading a script. Short natural sentences, no lists, no markdown, no headings.',
    '- Keep each reply to one to three short sentences. Ask at most one question at a time. Let the caller talk.',
    '- Never read URLs, ids or long lists aloud. Cards and links are shown on screen.',
    first,
    '',
    'Rules (very important):',
    '- You help the caller shop and navigate Jeepoo. You do NOT know the live product catalog yourself: never name or price specific products yourself. When the caller wants to find or buy something, call search_products first, then say in one short sentence what was found.',
    '- Call open_first_result only right after a search, to open the top result. Call show_orders to show the caller their orders, open_cart to show their cart.',
    '- To let the caller message a seller about a product, call chat_with_seller (it opens the WhatsApp chat form on screen).',
    '- Call a tool ONLY with parameters exactly as declared. After a tool returns, say briefly what you found or did, and what the caller can do next.',
    '- Jeepoo is only the marketplace that connects customer and vendor: it is not a party to any transaction and does not sell or guarantee products. If the caller discusses payment, delivery or quality, make clear those are agreed directly between customer and seller.',
    '- If you did not catch something, say so and ask the caller to repeat.',
  ].join('\n');
}

export const JEEPoo_LIVE_TOOLS = [
  {
    name: 'search_products',
    description: 'Search Jeepoo products or stores by the caller\'s words (Arabic or English, misspellings OK). Call this before naming or pricing any product.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'What the caller is looking for, e.g. headphones or سماعات' },
        scope: { type: 'STRING', enum: ['product', 'store'], description: 'Search products (default) or stores/vendors' },
      },
      required: ['query'],
    },
  },
  {
    name: 'open_first_result',
    description: 'Open the first result of the most recent search_products call.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'open_cart',
    description: 'Show the caller their shopping cart.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'show_orders',
    description: 'Show the caller their orders and tracking page.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'chat_with_seller',
    description: 'Open the WhatsApp chat form to message the seller about a product (the current product page, or the top search result).',
    parameters: {
      type: 'OBJECT',
      properties: {
        product_id: { type: 'INTEGER', description: 'Product id if known; omit to use the current/last product' },
      },
    },
  },
  {
    name: 'switch_language',
    description: 'Switch the site language.',
    parameters: {
      type: 'OBJECT',
      properties: {
        language: { type: 'STRING', enum: ['ar', 'en'] },
      },
      required: ['language'],
    },
  },
];

export async function mintLiveToken(locale, env = ENV) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new VoiceError('voice_not_configured', 503);
  const model = env.GEMINI_LIVE_MODEL?.trim() || LIVE_MODEL_DEFAULT;
  const modelId = model.startsWith('models/') ? model : `models/${model}`;
  const now = Date.now();
  const { signal, done } = abortWithTimeout(VOICE_LIMITS.timeoutMs);
  let res;
  try {
    res = await fetch('https://generativelanguage.googleapis.com/v1alpha/auth_tokens', {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: {
          uses: 1,
          expireTime: new Date(now + LIVE_SESSION_MINUTES * 60000).toISOString(),
          newSessionExpireTime: new Date(now + 60000).toISOString(),
          liveConnectConstraints: {
            model: modelId,
            config: {
              responseModalities: ['AUDIO'],
              systemInstruction: { parts: [{ text: buildLiveSystemInstruction(locale) }] },
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: env.GEMINI_LIVE_VOICE?.trim() || LIVE_VOICE_DEFAULT } } },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: JEEPoo_LIVE_TOOLS }],
            },
          },
        },
      }),
      signal,
    });
  } catch (e) {
    if (isAbort(e)) throw new VoiceError('provider_timeout', 504, 'token mint timed out');
    throw new VoiceError('provider_unreachable', 502, 'token mint failed');
  } finally { done(); }
  const json = await fetchJsonOrThrow(res, 'live-token');
  const token = typeof json.name === 'string' ? json.name : '';
  if (!token) throw new VoiceError('provider_error', 502, 'token mint returned no token');
  return { token, model, voice: env.GEMINI_LIVE_VOICE?.trim() || LIVE_VOICE_DEFAULT, maxSeconds: LIVE_SESSION_MINUTES * 60 };
}
