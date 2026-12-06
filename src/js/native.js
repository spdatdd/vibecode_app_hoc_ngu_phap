const PUSH_TOKEN_KEY = 'english_grammar_push_token_v1';

export const nativeState = {
  isNative: false,
  platform: 'web',
  pushStatus: 'unsupported', // 'unsupported' | 'prompt' | 'granted' | 'denied' | 'registered' | 'error'
  pushToken: loadSavedToken(),
  lastError: '',
  voices: [], // [{ id, name, lang, nativeIndex }]
  voicesLoaded: false,
  isPaused: false
};

function loadSavedToken() {
  try {
    return localStorage.getItem(PUSH_TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function saveToken(token) {
  nativeState.pushToken = token || '';
  try {
    if (token) localStorage.setItem(PUSH_TOKEN_KEY, token);
  } catch (e) {}
}

function getCapacitor() {
  return typeof window !== 'undefined' ? window.Capacitor : null;
}

export function isNativePlatform() {
  const cap = getCapacitor();
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

export async function loadTtsVoices(onUpdate) {
  const cap = getCapacitor();
  const tts = cap?.Plugins?.TextToSpeech;

  if (isNativePlatform() && tts && typeof tts.getSupportedVoices === 'function') {
    try {
      const res = await tts.getSupportedVoices();
      const raw = Array.isArray(res?.voices) ? res.voices : [];
      const enVoices = [];
      raw.forEach((v, idx) => {
        if (!v || !/^en\b/i.test(v.lang || '')) return;
        enVoices.push({
          id: v.voiceURI || v.name || `voice_${idx}`,
          name: v.name || v.voiceURI || `Voice ${idx + 1}`,
          lang: v.lang || 'en-US',
          nativeIndex: idx
        });
      });
      nativeState.voices = enVoices;
      nativeState.voicesLoaded = true;
      if (onUpdate) onUpdate();
      return enVoices;
    } catch (err) {
      console.warn('Could not load native TTS voices:', err);
    }
  }

  if ('speechSynthesis' in window) {
    const collectWebVoices = () => {
      const raw = window.speechSynthesis.getVoices() || [];
      const enVoices = raw
        .filter(v => /^en\b/i.test(v.lang || ''))
        .map(v => ({
          id: v.voiceURI || v.name,
          name: v.name,
          lang: v.lang || 'en-US',
          nativeIndex: -1
        }));
      if (enVoices.length > 0 || raw.length > 0) {
        nativeState.voices = enVoices;
        nativeState.voicesLoaded = true;
        if (onUpdate) onUpdate();
      }
      return enVoices;
    };

    const first = collectWebVoices();
    if (!first.length && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        collectWebVoices();
      }, { once: true });
    }
    return first;
  }

  nativeState.voicesLoaded = true;
  return [];
}

export function stopSpeaking() {
  const cap = getCapacitor();
  const tts = cap?.Plugins?.TextToSpeech;
  if (isNativePlatform() && tts) {
    tts.stop().catch(() => {});
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakNativeOrWeb(cleanText, rate = 0.95, voiceId = '') {
  const cap = getCapacitor();
  const tts = cap?.Plugins?.TextToSpeech;

  if (isNativePlatform() && tts) {
    try {
      await tts.stop().catch(() => {});
      if (!nativeState.voicesLoaded) {
        await loadTtsVoices();
      }
      const matched = voiceId
        ? nativeState.voices.find(v => v.id === voiceId || v.name === voiceId)
        : null;
      const opts = {
        text: cleanText,
        lang: matched?.lang || 'en-US',
        rate,
        pitch: 1.0,
        volume: 1.0,
        category: 'ambient'
      };
      if (matched && matched.nativeIndex >= 0) {
        opts.voice = matched.nativeIndex;
      }
      await tts.speak(opts);
      return;
    } catch (err) {
      console.warn('Native TTS fallback to Web Speech:', err);
    }
  }

  if (!('speechSynthesis' in window)) {
    alert('Thiết bị / trình duyệt không hỗ trợ phát âm.');
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(cleanText);
  u.lang = 'en-US';
  u.rate = rate;
  if (voiceId) {
    const webVoice = (window.speechSynthesis.getVoices() || [])
      .find(v => v.voiceURI === voiceId || v.name === voiceId);
    if (webVoice) {
      u.voice = webVoice;
      u.lang = webVoice.lang || 'en-US';
    }
  }
  window.speechSynthesis.speak(u);
}

let pushListenersBound = false;

function bindPushListeners(pushPlugin, { onNavigate, onStatusChange } = {}) {
  if (pushListenersBound) return;
  pushListenersBound = true;

  pushPlugin.addListener('registration', token => {
    saveToken(token?.value || '');
    nativeState.pushStatus = 'registered';
    nativeState.lastError = '';
    if (onStatusChange) onStatusChange();
  });

  pushPlugin.addListener('registrationError', err => {
    nativeState.pushStatus = 'error';
    nativeState.lastError = err?.error || 'Đăng ký Push Notification thất bại';
    console.error('Push registration error:', err);
    if (onStatusChange) onStatusChange();
  });

  pushPlugin.addListener('pushNotificationReceived', notification => {
    console.log('Push received:', notification);
  });

  pushPlugin.addListener('pushNotificationActionPerformed', action => {
    const data = action?.notification?.data || {};
    if (onNavigate && data.bookId && data.unitNumber) {
      onNavigate(data.bookId, Number(data.unitNumber), data.mode === 'quiz' ? 'quiz' : 'lesson');
    }
  });
}

function handleBackgroundState(paused) {
  if (nativeState.isPaused === paused) return;
  nativeState.isPaused = paused;
  if (paused) {
    stopSpeaking();
    if (window.ThreeSpatial && typeof window.ThreeSpatial.pause === 'function') {
      window.ThreeSpatial.pause();
    }
  } else {
    if (window.ThreeSpatial && typeof window.ThreeSpatial.resume === 'function') {
      window.ThreeSpatial.resume();
    }
  }
}

let lifecycleBound = false;

function bindLifecyclePause() {
  if (lifecycleBound) return;
  lifecycleBound = true;

  window.__onNativeLifecycle = paused => handleBackgroundState(!!paused);

  document.addEventListener('visibilitychange', () => {
    handleBackgroundState(document.hidden);
  });
  window.addEventListener('pagehide', () => handleBackgroundState(true));
  window.addEventListener('pageshow', () => handleBackgroundState(false));
}

export async function requestPushPermission(handlers = {}) {
  const cap = getCapacitor();
  const pushPlugin = cap?.Plugins?.PushNotifications;

  if (!isNativePlatform() || !pushPlugin) {
    nativeState.pushStatus = 'unsupported';
    if (handlers.onStatusChange) handlers.onStatusChange();
    return false;
  }

  bindPushListeners(pushPlugin, handlers);

  try {
    let perm = await pushPlugin.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await pushPlugin.requestPermissions();
    }

    if (perm.receive !== 'granted') {
      nativeState.pushStatus = 'denied';
      if (handlers.onStatusChange) handlers.onStatusChange();
      return false;
    }

    nativeState.pushStatus = 'granted';
    await pushPlugin.register();
    if (handlers.onStatusChange) handlers.onStatusChange();
    return true;
  } catch (err) {
    nativeState.pushStatus = 'error';
    nativeState.lastError = err?.message || String(err);
    if (handlers.onStatusChange) handlers.onStatusChange();
    return false;
  }
}

export async function initNativeBridge(handlers = {}) {
  const cap = getCapacitor();
  nativeState.isNative = isNativePlatform();
  nativeState.platform = cap?.getPlatform ? cap.getPlatform() : 'web';

  bindLifecyclePause();
  loadTtsVoices(handlers.onStatusChange);

  const pushPlugin = cap?.Plugins?.PushNotifications;
  if (!nativeState.isNative || !pushPlugin) {
    nativeState.pushStatus = 'unsupported';
    return;
  }

  bindPushListeners(pushPlugin, handlers);

  try {
    const perm = await pushPlugin.checkPermissions();
    if (perm.receive === 'granted') {
      nativeState.pushStatus = nativeState.pushToken ? 'registered' : 'granted';
      await pushPlugin.register();
    } else if (perm.receive === 'denied') {
      nativeState.pushStatus = 'denied';
    } else {
      nativeState.pushStatus = 'prompt';
    }
  } catch (err) {
    nativeState.pushStatus = 'error';
    nativeState.lastError = err?.message || String(err);
  }
}
