/* Jeepoo voice client — ported from wakeelypro-new's use-voice.ts patterns.
   TTS: server neural voice first (ElevenLabs -> OpenAI shimmer -> Azure ar-JO -> Gemini)
        via POST /api/voice/tts, else the best FEMALE browser voice.
   STT: server Whisper (POST /api/voice/stt) when configured, else the browser
        SpeechRecognition engine with an Arabic locale chain (ar-JO -> ar-SA -> ar).
   Live hands-free calls live in voice-live.js (Gemini Live). */
(function () {
  'use strict';

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis || null;

  let activeRecognition = null;
  let activeRecorder = null;
  let activeStream = null;
  let serverStatus = null;
  let statusPromise = null;
  let voicesCache = [];
  let speakGeneration = 0;
  let currentAudio = null;

  function refreshVoices() {
    if (!synth) return;
    const list = synth.getVoices();
    if (list.length) voicesCache = list;
  }
  if (synth) {
    refreshVoices();
    synth.onvoiceschanged = refreshVoices;
  }

  function loadVoiceStatus() {
    if (statusPromise) return statusPromise;
    statusPromise = fetch('/api/voice/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return null;
        serverStatus = {
          stt: d.stt || null,
          tts: d.tts || null,
          ttsLocales: Array.isArray(d.ttsLocales) ? d.ttsLocales : (d.tts ? ['ar', 'en'] : []),
          live: Boolean(d.live),
        };
        return serverStatus;
      })
      .catch(() => null);
    return statusPromise;
  }
  loadVoiceStatus();

  function pickVoice(lang) {
    if (!voicesCache.length) refreshVoices();
    const wanted = lang === 'ar' ? 'ar' : 'en';
    const FEMALE = /(salma|hoda|zariyah|layla|fatima|maryam|noor|aria|jenny|samantha|zira|google uk english female|google us english female|libby|sonia)/i;
    const MALE = /(naayf|male|david|daniel|mark|guy|christopher|eric|ahmed)/i;
    const scored = voicesCache
      .filter((v) => (v.lang || '').toLowerCase().startsWith(wanted))
      .map((v) => {
        const name = `${v.name} ${v.lang}`.toLowerCase();
        let score = 0;
        if (name.includes('google')) score += 50;
        if (name.includes('microsoft')) score += 40;
        if (/(natural|neural|aria|jenny|samantha|zira|salma|hoda|zariyah|layla|fatima)/.test(name)) score += 30;
        if (FEMALE.test(name)) score += 45;
        if (MALE.test(name)) score -= 40;
        if (v.localService === false) score += 10;
        if (lang === 'ar' && name.includes('ar-jo')) score += 20;
        if (lang === 'en' && /en[-_]us/.test(name)) score += 20;
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);
    return scored[0]?.v || null;
  }

  function chunkSpeechText(text, maxLen = 450) {
    const clean = String(text || '').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];
    const sentences = clean.match(/[^.!؟?…]+[.!؟?…]*\s*/g) || [clean];
    const chunks = [];
    let current = '';
    for (const sentence of sentences) {
      const pieces = [];
      let rest = sentence;
      while (rest.length > maxLen) {
        let cut = rest.lastIndexOf(' ', maxLen);
        if (cut < 40) cut = maxLen;
        pieces.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) pieces.push(rest);
      for (const piece of pieces) {
        if ((current + ' ' + piece).trim().length > maxLen && current.trim()) {
          chunks.push(current.trim());
          current = piece;
        } else {
          current = `${current} ${piece}`.trim();
        }
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  /* ------------------------------ TTS: browser ------------------------------ */

  function speakBrowser(text, { lang = 'ar', rate, onEnd } = {}) {
    return new Promise((resolve) => {
      if (!synth || !('SpeechSynthesisUtterance' in window) || !text) { onEnd?.(); resolve(false); return; }
      const gen = speakGeneration;
      try { synth.cancel(); } catch { /* noop */ }
      const chunks = chunkSpeechText(text, 220);
      let finished = 0;
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        onEnd?.();
        resolve(ok && gen === speakGeneration);
      };
      const guardMs = Math.min(60000, 3000 + text.length * 110);
      const guard = setTimeout(() => finish(true), guardMs);
      const doneOne = () => {
        finished += 1;
        if (finished >= chunks.length) { clearTimeout(guard); finish(true); }
      };
      // Chrome swallows speak() issued immediately after cancel() — delay slightly.
      setTimeout(() => {
        if (!voicesCache.length) refreshVoices();
        const voice = pickVoice(lang);
        chunks.forEach((chunk) => {
          try {
            const utter = new SpeechSynthesisUtterance(chunk);
            utter.lang = voice?.lang || (lang === 'ar' ? 'ar-JO' : 'en-US');
            if (voice) utter.voice = voice;
            utter.rate = rate ?? (lang === 'ar' ? 1.12 : 1.06);
            utter.pitch = 1;
            utter.onend = doneOne;
            utter.onerror = doneOne;
            synth.speak(utter);
          } catch { doneOne(); }
        });
        if (!chunks.length) { clearTimeout(guard); finish(false); }
      }, 90);
    });
  }

  /* ------------------------------- TTS: server ------------------------------ */

  function playAudioBlob(blob, gen) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const el = currentAudio || new Audio();
      currentAudio = el;
      const cleanup = () => URL.revokeObjectURL(url);
      el.onended = () => { cleanup(); resolve(gen === speakGeneration); };
      el.onerror = () => { cleanup(); reject(new Error('audio-playback-failed')); };
      el.src = url;
      el.play().catch(() => { cleanup(); reject(new Error('audio-rejected')); });
    });
  }

  async function speak(text, { lang = 'ar', rate, pitch, onEnd } = {}) {
    const gen = ++speakGeneration;
    const status = await loadVoiceStatus().catch(() => null);
    if (status?.ttsLocales?.includes(lang)) {
      try {
        const chunks = text.length > 600 ? chunkSpeechText(text, 450) : [text];
        for (const chunk of chunks) {
          if (gen !== speakGeneration) return false;
          const res = await fetch('/api/voice/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: chunk, locale: lang }),
          });
          if (!res.ok) throw new Error(`tts-${res.status}`);
          const blob = await res.blob();
          if (gen !== speakGeneration) return false;
          await playAudioBlob(blob, gen);
        }
        onEnd?.();
        return gen === speakGeneration;
      } catch {
        if (gen !== speakGeneration) return false;
        // fall through to the browser voice
      }
    }
    const ok = await speakBrowser(text, { lang, rate: rate ?? (lang === 'ar' ? 1.12 : 1.06), onEnd });
    return ok;
  }

  function stopSpeaking() {
    speakGeneration += 1;
    try {
      if (currentAudio) { currentAudio.pause(); currentAudio.removeAttribute('src'); }
    } catch { /* noop */ }
    try { synth?.cancel(); } catch { /* noop */ }
  }

  /* --------------------------------- STT ----------------------------------- */

  function stopListening() {
    try { activeRecognition?.stop(); } catch { /* noop */ }
    activeRecognition = null;
    try {
      if (activeRecorder && activeRecorder.state !== 'inactive') activeRecorder.stop();
    } catch { /* noop */ }
    activeRecorder = null;
    try { activeStream?.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
    activeStream = null;
  }

  function listenBrowser({ lang = 'ar', onInterim, onFinal, onError, onStart, onEnd } = {}) {
    if (!Recognition) { onError?.('unsupported'); return false; }
    stopListening();
    stopSpeaking();
    const chain = lang === 'ar' ? ['ar-JO', 'ar-SA', 'ar-EG', 'ar'] : ['en-US', 'en-GB', 'en'];
    let idx = 0;
    let gotResult = false;
    let stopTimer = null;
    const clearStopTimer = () => { if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; } };

    const launch = () => {
      const rec = new Recognition();
      activeRecognition = rec;
      rec.lang = chain[idx];
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      rec.onstart = () => onStart?.();
      rec.onresult = (event) => {
        let finalText = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) finalText += transcript;
          else interim += transcript;
        }
        const shown = (finalText + interim).trim();
        if (shown) onInterim?.(shown);
        if (finalText.trim() && !gotResult) {
          gotResult = true;
          clearStopTimer();
          onFinal?.(finalText.trim().slice(0, 600));
          try { rec.stop(); } catch { /* noop */ }
        }
      };
      rec.onerror = (event) => {
        const code = event.error || 'error';
        if (code === 'aborted') return;
        if ((code === 'language-not-supported' || code === 'language-unavailable') && idx + 1 < chain.length) {
          idx += 1;
          try { rec.abort(); } catch { /* noop */ }
          launch();
          return;
        }
        clearStopTimer();
        onError?.(code);
        onEnd?.();
      };
      rec.onend = () => { clearStopTimer(); onEnd?.(); };
      try {
        rec.start();
      } catch {
        onError?.('start-failed');
        onEnd?.();
        return;
      }
      stopTimer = setTimeout(() => { try { rec.stop(); } catch { /* noop */ } }, 12000);
    };
    launch();
    return true;
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const c of candidates) {
      try { if (MediaRecorder.isTypeSupported(c)) return c; } catch { /* ignore */ }
    }
    return '';
  }

  function listenServer({ lang = 'ar', onInterim, onFinal, onError, onStart, onEnd } = {}) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return listenBrowser({ lang, onInterim, onFinal, onError, onStart, onEnd });
    }
    stopListening();
    stopSpeaking();
    let stopTimer = null;
    const clearStopTimer = () => { if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; } };
    const FALLBACK_CODES = new Set([
      'provider_error', 'provider_timeout', 'provider_unreachable',
      'provider_rate_limited', 'rate_limited', 'unauthorized', 'voice_not_configured',
    ]);

    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }).then((stream) => {
      activeStream = stream;
      const mimeType = pickRecorderMime();
      let rec;
      try {
        rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      } catch {
        try { rec = new MediaRecorder(stream); } catch {
          stopListening();
          onError?.('default');
          onEnd?.();
          return;
        }
      }
      activeRecorder = rec;
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      rec.onerror = () => {
        clearStopTimer();
        stopListening();
        onError?.('default');
        onEnd?.();
      };
      rec.onstop = async () => {
        clearStopTimer();
        const type = rec.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type });
        try { activeStream?.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
        activeStream = null;
        activeRecorder = null;
        if (blob.size < 1200) {
          onError?.('no-speech');
          onEnd?.();
          return;
        }
        try {
          const fd = new FormData();
          fd.append('audio', blob, type.includes('mp4') ? 'speech.mp4' : 'speech.webm');
          fd.append('locale', lang);
          const res = await fetch('/api/voice/stt', { method: 'POST', body: fd });
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            const code = data?.error || 'provider_error';
            if (FALLBACK_CODES.has(code) && Recognition) {
              listenBrowser({ lang, onInterim, onFinal, onError, onStart, onEnd });
              return;
            }
            onError?.(code === 'rate_limited' ? 'rate_limited' : code);
            onEnd?.();
            return;
          }
          const text = (data?.text || '').trim();
          if (text) {
            onInterim?.(text);
            onFinal?.(text.slice(0, 600));
          } else {
            onError?.('no-speech');
          }
          onEnd?.();
        } catch {
          if (Recognition) {
            listenBrowser({ lang, onInterim, onFinal, onError, onStart, onEnd });
            return;
          }
          onError?.('provider_error');
          onEnd?.();
        }
      };
      try {
        rec.start();
      } catch {
        stopListening();
        onError?.('default');
        onEnd?.();
        return;
      }
      onStart?.();
      stopTimer = setTimeout(() => {
        try { if (rec.state !== 'inactive') rec.stop(); } catch { /* noop */ }
      }, 12000);
    }).catch((e) => {
      const name = e?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') onError?.('not-allowed');
      else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') onError?.('audio-capture');
      else onError?.('default');
      onEnd?.();
    });
    return true;
  }

  function listen(opts = {}) {
    if (serverStatus?.stt) return listenServer(opts);
    return listenBrowser(opts);
  }

  const api = {
    synthesisSupported: Boolean(synth),
    listen,
    listenBrowser,
    listenServer,
    stopListening,
    speak,
    speakBrowser,
    stopSpeaking,
    loadVoiceStatus,
    serverStatus: () => serverStatus,
    serverSttSupported: () => Boolean(serverStatus?.stt),
    serverTtsSupported: (lang) => Boolean(serverStatus?.ttsLocales?.includes(lang || 'ar')),
    getVoices: () => voicesCache,
  };
  Object.defineProperty(api, 'recognitionSupported', {
    enumerable: true,
    get: () => Boolean(Recognition) || Boolean(serverStatus?.stt),
  });
  window.JeepooVoice = api;
})();
