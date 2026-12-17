/* Jeepoo live voice call — ported from wakeelypro-new's use-live-call.ts + audio.ts,
   speaking the Gemini Live WebSocket protocol directly (no SDK):
   1. POST /api/voice/live-token -> one-use ephemeral token (persona/voice/tools locked server-side)
   2. WSS to Gemini Live (v1alpha, access_token=<ephemeral>) + minimal setup {model}
   3. Mic streamed at 16 kHz PCM continuously — Google does voice-activity detection (hands-free)
   4. Reply audio (24 kHz PCM) played gaplessly; `interrupted` cuts playback instantly (barge-in)
   5. Tool calls are handed to the page (onToolCall) and answered with toolResponse
   Sessions are hard-capped at 10 minutes by the token itself. */
(function () {
  'use strict';

  const INPUT_RATE = 16000;
  const OUTPUT_RATE = 24000;
  const WORKLET_URL = '/voice-live/capture-worklet.js';

  class LiveCallError extends Error {
    constructor(code, detail) {
      super(code);
      this.code = code;
      this.detail = detail;
    }
  }

  function isMicProblem(err) {
    const name = err instanceof Error ? err.name : '';
    return ['NotAllowedError', 'SecurityError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError', 'AbortError'].includes(name);
  }
  function describeError(err) {
    if (err instanceof Error) return `${err.name}: ${err.message}`.slice(0, 120);
    return String(err).slice(0, 120);
  }
  function detectSupport() {
    return typeof navigator !== 'undefined'
      && typeof navigator.mediaDevices?.getUserMedia === 'function'
      && Boolean(window.AudioContext)
      && Boolean(window.AudioWorkletNode);
  }

  function floatTo16BitPcmBase64(float32) {
    const pcm = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    const bytes = new Uint8Array(pcm.buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }
  function base64ToFloat32(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const pcm = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const out = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 0x8000;
    return out;
  }

  class MicCapture {
    constructor() {
      this.ctx = null;
      this.stream = null;
      this.node = null;
      this.sink = null;
    }
    async start(onChunk) {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.ctx = new AudioContext({ sampleRate: INPUT_RATE });
      await this.ctx.resume().catch(() => {});
      const source = this.ctx.createMediaStreamSource(this.stream);
      try {
        await this.ctx.audioWorklet.addModule(WORKLET_URL);
        const node = new AudioWorkletNode(this.ctx, 'cap');
        node.port.onmessage = (e) => onChunk(e.data);
        source.connect(node); // not connected to destination: no mic echo
        this.node = node;
      } catch (err) {
        console.warn('[voice-live] AudioWorklet unavailable, using ScriptProcessor fallback:', err);
        const proc = this.ctx.createScriptProcessor(2048, 1, 1);
        proc.onaudioprocess = (e) => onChunk(new Float32Array(e.inputBuffer.getChannelData(0)));
        this.sink = this.ctx.createGain();
        this.sink.gain.value = 0;
        source.connect(proc);
        proc.connect(this.sink);
        this.sink.connect(this.ctx.destination);
        this.node = proc;
      }
    }
    async stop() {
      try { this.node?.disconnect(); this.sink?.disconnect(); } catch { /* already disconnected */ }
      try { this.stream?.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
      await this.ctx?.close().catch(() => {});
      this.node = null;
      this.sink = null;
      this.stream = null;
      this.ctx = null;
    }
  }

  class PcmPlayer {
    constructor() {
      this.ctx = new AudioContext({ sampleRate: OUTPUT_RATE });
      this.nextStart = 0;
      this.sources = new Set();
      void this.ctx.resume().catch(() => {});
    }
    isPlaying() { return this.sources.size > 0; }
    enqueue(b64) {
      const samples = base64ToFloat32(b64);
      if (!samples.length) return;
      const buffer = this.ctx.createBuffer(1, samples.length, OUTPUT_RATE);
      buffer.copyToChannel(new Float32Array(samples), 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.ctx.destination);
      this.nextStart = Math.max(this.nextStart, this.ctx.currentTime);
      src.start(this.nextStart);
      this.nextStart += buffer.duration;
      this.sources.add(src);
      src.onended = () => this.sources.delete(src);
    }
    stop() {
      this.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
      this.sources.clear();
      this.nextStart = 0;
    }
    async close() {
      this.stop();
      await this.ctx.close().catch(() => {});
    }
  }

  class LiveCall {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.status = 'idle';
      this.speaking = false;
      this.ws = null;
      this.mic = null;
      this.player = null;
      this.intentional = false;
      this.limitTimer = null;
      this.speakPoll = null;
      this.setupResolve = null;
    }

    setStatus(status, speaking) {
      this.status = status;
      if (speaking !== undefined) this.speaking = speaking;
      this.cb.onStatus?.(status, this.speaking);
    }

    async stop() {
      this.intentional = true;
      if (this.limitTimer) { clearTimeout(this.limitTimer); this.limitTimer = null; }
      if (this.speakPoll) { clearInterval(this.speakPoll); this.speakPoll = null; }
      const ws = this.ws;
      const mic = this.mic;
      const player = this.player;
      this.ws = null;
      this.mic = null;
      this.player = null;
      this.setupResolve = null;
      this.setStatus('idle', false);
      try { ws?.close(); } catch { /* already closed */ }
      await mic?.stop().catch(() => {});
      await player?.close().catch(() => {});
    }

    async runTools(calls) {
      const functionResponses = await Promise.all(calls.map(async (call) => {
        try {
          const output = await this.cb.onToolCall(call.name ?? '', call.args ?? {});
          return { id: call.id, name: call.name, response: { output } };
        } catch {
          return {
            id: call.id,
            name: call.name,
            response: { error: 'The action failed. Tell the caller briefly and offer to try again or use the on-screen links.' },
          };
        }
      }));
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
      }
    }

    onMessage(ev) {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.setupComplete) {
        this.setupResolve?.();
        this.setupResolve = null;
        return;
      }
      const content = msg.serverContent;
      if (content?.interrupted) this.player?.stop();
      for (const part of content?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) this.player?.enqueue(part.inlineData.data);
      }
      if (content?.inputTranscription?.text) this.cb.onText?.('user', content.inputTranscription.text);
      if (content?.outputTranscription?.text) this.cb.onText?.('assistant', content.outputTranscription.text);
      if (content?.turnComplete) this.cb.onTurnComplete?.();
      const calls = msg.toolCall?.functionCalls;
      if (calls?.length) void this.runTools(calls);
    }

    async start(locale) {
      if (this.status !== 'idle') return;
      this.intentional = false;
      this.setStatus('connecting', false);
      try {
        if (!detectSupport()) throw new LiveCallError('unsupported');

        const res = await fetch('/api/voice/live-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ locale: locale === 'en' ? 'en' : 'ar' }),
        });
        if (res.status === 429) throw new LiveCallError('rate');
        if (res.status === 503) throw new LiveCallError('not_configured');
        if (!res.ok) throw new LiveCallError('generic');
        const { token, model, maxSeconds } = await res.json();
        if (!token || !model) throw new LiveCallError('generic');

        // Created inside the click handler so iOS/Safari allow audio playback.
        this.player = new PcmPlayer();

        const modelId = model.startsWith('models/') ? model : `models/${model}`;
        const ws = new WebSocket(
          `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?access_token=${encodeURIComponent(token)}`
        );
        this.ws = ws;
        ws.onmessage = (ev) => this.onMessage(ev);
        ws.onerror = (ev) => {
          console.error('[live-call] socket error:', ev);
          this.cb.onError?.('generic', 'connection error');
        };
        ws.onclose = () => {
          if (!this.intentional && this.status !== 'idle') {
            this.cb.onError?.('ended');
            void this.stop();
          }
        };
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve, { once: true });
          ws.addEventListener('error', () => reject(new LiveCallError('generic', 'websocket open failed')), { once: true });
        });

        // Minimal setup: persona/voice/tools are locked into the ephemeral token.
        ws.send(JSON.stringify({ setup: { model: modelId } }));
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new LiveCallError('generic', 'setup timed out')), 15000);
          this.setupResolve = () => { clearTimeout(timer); resolve(); };
        });
        if (this.intentional || ws.readyState !== WebSocket.OPEN) throw new LiveCallError('ended');

        this.mic = new MicCapture();
        try {
          await this.mic.start((chunk) => {
            if (this.ws?.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({
                realtimeInput: {
                  audio: { data: floatTo16BitPcmBase64(chunk), mimeType: 'audio/pcm;rate=16000' },
                },
              }));
            }
          });
        } catch (err) {
          console.error('[live-call] microphone setup failed:', err);
          throw new LiveCallError(isMicProblem(err) ? 'mic' : 'generic', describeError(err));
        }

        this.setStatus('live', false);
        this.speakPoll = setInterval(() => {
          const playing = this.player?.isPlaying() ?? false;
          if (playing !== this.speaking) this.setStatus('live', playing);
        }, 150);
        this.limitTimer = setTimeout(() => {
          this.cb.onError?.('ended');
          void this.stop();
        }, Math.max(30, (maxSeconds || 600) - 5) * 1000);
      } catch (e) {
        console.error('[live-call] start failed:', e);
        await this.stop();
        if (e instanceof LiveCallError) this.cb.onError?.(e.code, e.detail);
        else this.cb.onError?.('generic', describeError(e));
      }
    }
  }

  window.JeepooLiveCall = {
    supported: detectSupport(),
    create: (callbacks) => new LiveCall(callbacks),
  };
})();
