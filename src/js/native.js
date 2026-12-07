const PUSH_TOKEN_KEY = 'english_grammar_push_token_v1';
const LOCAL_NOTIF_KEY = 'english_grammar_local_notif_v1';
const LAST_REMINDER_KEY = 'english_grammar_last_reminder_v1';

let webReminderTimer = null;

function parseMinutes(hhmm) {
  const [h, m] = String(hhmm || '08:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

export function computeReminderSlots(start = '08:00', end = '21:00', intervalMins = 60) {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  const step = Math.max(15, Number(intervalMins) || 60);

  if (step >= 1440 || e < s) {
    return [{ hour: Math.floor(s / 60), minute: s % 60 }];
  }

  const slots = [];
  for (let t = s; t <= e && slots.length < 24; t += step) {
    slots.push({ hour: Math.floor(t / 60), minute: t % 60 });
  }
  return slots.length ? slots : [{ hour: Math.floor(s / 60), minute: s % 60 }];
}

export function showReminderToast(title, body) {
  if (typeof document === 'undefined') return;
  let toast = document.getElementById('studyReminderToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'studyReminderToast';
    toast.className = 'reminder-toast glass';
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <div style="font-weight:700;font-size:0.92rem;">${title}</div>
    <div style="font-size:0.82rem;color:var(--text-muted);margin-top:2px;">${body}</div>
  `;
  toast.classList.add('show');
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.remove('show'), 4500);
}

function triggerWebReminder(title, body, forceToast = false) {
  try {
    localStorage.setItem(LAST_REMINDER_KEY, String(Date.now()));
  } catch (e) {}

  let sentNativeWeb = false;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
      sentNativeWeb = true;
    } catch (e) {}
  }
  if (forceToast || !sentNativeWeb) {
    showReminderToast(title, body);
  }
}

export async function applyStudyReminderSchedule(settings = {}, { sendTest = false } = {}) {
  const enabled = Boolean(settings.reminderEnabled);
  const start = settings.reminderStart || '08:00';
  const end = settings.reminderEnd || '21:00';
  const intervalMins = Number(settings.reminderIntervalMins) || 60;

  const cap = getCapacitor();
  const localNotif = cap?.Plugins?.LocalNotifications;

  if (isNativePlatform() && localNotif) {
    try {
      const cancelIds = Array.from({ length: 25 }, (_, i) => ({ id: 1001 + i }));
      await localNotif.cancel({ notifications: cancelIds }).catch(() => {});

      if (!enabled) {
        saveLocalNotifEnabled(false);
        return true;
      }

      let perm = await localNotif.checkPermissions();
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await localNotif.requestPermissions();
      }
      if (perm.display !== 'granted') {
        nativeState.pushStatus = 'denied';
        return false;
      }

      const slots = computeReminderSlots(start, end, intervalMins);
      const notifications = slots.map((slot, idx) => ({
        id: 1001 + idx,
        title: '📚 English Grammar Studio',
        body: 'Đã đến giờ ôn Ngữ pháp Tiếng Anh! Hãy dành 5 phút học ngay.',
        schedule: {
          on: { hour: slot.hour, minute: slot.minute },
          repeats: true,
          allowWhileIdle: true
        }
      }));

      if (sendTest) {
        notifications.push({
          id: 1025,
          title: '🔔 Đã bật nhắc nhở học tập',
          body: `Nhắc trong khung ${start} – ${end}.`,
          schedule: { at: new Date(Date.now() + 1200) }
        });
      }

      await localNotif.schedule({ notifications });
      saveLocalNotifEnabled(true);
      nativeState.pushStatus = 'local';
      return true;
    } catch (err) {
      console.warn('Native reminder schedule failed:', err);
      return false;
    }
  }

  // Web mode scheduler
  if (webReminderTimer) {
    clearInterval(webReminderTimer);
    webReminderTimer = null;
  }

  if (!enabled) return true;

  if ('Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch (e) {}
  }

  if (sendTest) {
    triggerWebReminder(
      '📚 Nhắc nhở học tập',
      `Đã bật lịch nhắc từ ${start} đến ${end}.`,
      true
    );
  }

  webReminderTimer = setInterval(() => {
    const now = new Date();
    const curMins = now.getHours() * 60 + now.getMinutes();
    const s = parseMinutes(start);
    const e = parseMinutes(end);
    const inWindow = e >= s ? (curMins >= s && curMins <= e) : (curMins >= s || curMins <= e);
    if (!inWindow) return;

    let last = 0;
    try { last = Number(localStorage.getItem(LAST_REMINDER_KEY) || 0); } catch (err) {}
    if (Date.now() - last >= intervalMins * 60 * 1000) {
      triggerWebReminder(
        '📚 Đã đến giờ học Ngữ pháp!',
        'Dành 5 phút ôn lại 1 Unit hoặc làm vài câu trắc nghiệm nhé.'
      );
    }
  }, 60 * 1000);

  return true;
}

export const nativeState = {
  isNative: false,
  platform: 'web',
  hasFirebase: false,
  pushStatus: 'unsupported', // 'unsupported' | 'prompt' | 'local' | 'granted' | 'denied' | 'registered' | 'error'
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

function loadLocalNotifEnabled() {
  try {
    return localStorage.getItem(LOCAL_NOTIF_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function saveLocalNotifEnabled(val) {
  try {
    localStorage.setItem(LOCAL_NOTIF_KEY, val ? '1' : '0');
  } catch (e) {}
}

function getCapacitor() {
  return typeof window !== 'undefined' ? window.Capacitor : null;
}

export function isNativePlatform() {
  const cap = getCapacitor();
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

export function hasFirebaseConfig() {
  try {
    return !!(window.__AndroidBridge && typeof window.__AndroidBridge.hasFirebase === 'function' && window.__AndroidBridge.hasFirebase());
  } catch (e) {
    return false;
  }
}

function readAndroidGoogleVoices() {
  try {
    const ab = window.__AndroidBridge;
    if (!ab || typeof ab.getGoogleTtsVoices !== 'function') return null;
    const raw = JSON.parse(ab.getGoogleTtsVoices() || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.map((v, idx) => ({
      id: v.id || `google_${idx}`,
      name: v.name || v.id || `Google Voice ${idx + 1}`,
      lang: v.lang || 'en-US',
      nativeIndex: idx,
      source: 'google-android'
    }));
  } catch (e) {
    return null;
  }
}

export async function loadTtsVoices(onUpdate) {
  const ab = typeof window !== 'undefined' ? window.__AndroidBridge : null;
  if (ab && typeof ab.getGoogleTtsVoices === 'function') {
    window.__onGoogleTtsReady = () => {
      const refreshed = readAndroidGoogleVoices();
      if (refreshed && refreshed.length > 0) {
        nativeState.voices = refreshed;
        nativeState.voicesLoaded = true;
        if (onUpdate) onUpdate();
      }
    };
    const googleVoices = readAndroidGoogleVoices();
    if (googleVoices && googleVoices.length > 0) {
      nativeState.voices = googleVoices;
      nativeState.voicesLoaded = true;
      if (onUpdate) onUpdate();
      return googleVoices;
    }
  }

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
  try {
    const ab = window.__AndroidBridge;
    if (ab && typeof ab.stopGoogleTts === 'function') {
      ab.stopGoogleTts();
    }
  } catch (e) {}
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
  try {
    const ab = window.__AndroidBridge;
    if (ab && typeof ab.isGoogleTtsReady === 'function' && ab.isGoogleTtsReady() && typeof ab.speakGoogleTts === 'function') {
      ab.speakGoogleTts(String(cleanText || ''), Number(rate) || 0.95, String(voiceId || ''));
      return;
    }
  } catch (e) {}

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

async function scheduleDailyStudyReminder(localNotif, sendImmediateTest = false) {
  try {
    await localNotif.cancel({ notifications: [{ id: 1001 }, { id: 1002 }] }).catch(() => {});

    const notifications = [
      {
        id: 1001,
        title: '📚 English Grammar Studio',
        body: 'Đã đến giờ ôn Ngữ pháp Tiếng Anh! Hãy dành 5 phút học 1 Unit mới hôm nay.',
        schedule: {
          on: { hour: 20, minute: 0 },
          repeats: true,
          allowWhileIdle: true
        }
      }
    ];

    if (sendImmediateTest) {
      notifications.push({
        id: 1002,
        title: '🔔 Đã bật thông báo học tập',
        body: 'Ứng dụng sẽ nhắc bạn ôn ngữ pháp lúc 20:00 mỗi ngày.',
        schedule: { at: new Date(Date.now() + 1500) }
      });
    }

    await localNotif.schedule({ notifications });
    saveLocalNotifEnabled(true);
    return true;
  } catch (err) {
    console.warn('Schedule local notification failed:', err);
    return false;
  }
}

function handleBackgroundState(paused) {
  if (nativeState.isPaused === paused) return;
  nativeState.isPaused = paused;
  if (paused) {
    stopSpeaking();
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
  const localNotif = cap?.Plugins?.LocalNotifications;
  const pushPlugin = cap?.Plugins?.PushNotifications;

  if (!isNativePlatform() || (!localNotif && !pushPlugin)) {
    nativeState.pushStatus = 'unsupported';
    if (handlers.onStatusChange) handlers.onStatusChange();
    return false;
  }

  try {
    // 1. Always prefer LocalNotifications for permission + offline daily reminder (never crashes without Firebase)
    if (localNotif) {
      let perm = await localNotif.checkPermissions();
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await localNotif.requestPermissions();
      }
      if (perm.display !== 'granted') {
        nativeState.pushStatus = 'denied';
        if (handlers.onStatusChange) handlers.onStatusChange();
        return false;
      }

      await scheduleDailyStudyReminder(localNotif, true);
      nativeState.pushStatus = 'local';
      nativeState.lastError = '';
    }

    // 2. Only register FCM PushNotifications when google-services.json is configured
    if (pushPlugin && hasFirebaseConfig()) {
      bindPushListeners(pushPlugin, handlers);
      let perm = await pushPlugin.checkPermissions();
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        perm = await pushPlugin.requestPermissions();
      }
      if (perm.receive === 'granted') {
        nativeState.pushStatus = 'granted';
        await pushPlugin.register();
      }
    }

    if (handlers.onStatusChange) handlers.onStatusChange();
    return true;
  } catch (err) {
    nativeState.pushStatus = 'error';
    nativeState.lastError = err?.message || String(err);
    if (handlers.onStatusChange) handlers.onStatusChange();
    return false;
  }
}

export function exitNativeApp() {
  try {
    const ab = window.__AndroidBridge;
    if (ab && typeof ab.exitApp === 'function') {
      ab.exitApp();
      return true;
    }
  } catch (e) {}
  const cap = getCapacitor();
  const appPlugin = cap?.Plugins?.App;
  if (appPlugin && typeof appPlugin.exitApp === 'function') {
    appPlugin.exitApp();
    return true;
  }
  return false;
}

export async function initNativeBridge(handlers = {}) {
  const cap = getCapacitor();
  nativeState.isNative = isNativePlatform();
  nativeState.platform = cap?.getPlatform ? cap.getPlatform() : 'web';
  nativeState.hasFirebase = hasFirebaseConfig();

  bindLifecyclePause();
  loadTtsVoices(handlers.onStatusChange);

  if (typeof window !== 'undefined' && typeof handlers.onBack === 'function') {
    window.__onNativeBack = () => handlers.onBack();
    const appPlugin = cap?.Plugins?.App;
    if (appPlugin && typeof appPlugin.addListener === 'function') {
      appPlugin.addListener('backButton', () => handlers.onBack());
    }
  }

  if (handlers.settings?.reminderEnabled) {
    applyStudyReminderSchedule(handlers.settings);
  }

  if (!nativeState.isNative) {
    nativeState.pushStatus = 'unsupported';
    return;
  }

  const localNotif = cap?.Plugins?.LocalNotifications;
  const pushPlugin = cap?.Plugins?.PushNotifications;

  try {
    if (localNotif) {
      const perm = await localNotif.checkPermissions();
      if (perm.display === 'granted' && loadLocalNotifEnabled()) {
        nativeState.pushStatus = 'local';
      } else if (perm.display === 'denied') {
        nativeState.pushStatus = 'denied';
      } else {
        nativeState.pushStatus = 'prompt';
      }
    }

    if (pushPlugin && nativeState.hasFirebase) {
      bindPushListeners(pushPlugin, handlers);
      const perm = await pushPlugin.checkPermissions();
      if (perm.receive === 'granted') {
        nativeState.pushStatus = nativeState.pushToken ? 'registered' : 'granted';
        await pushPlugin.register();
      }
    }
  } catch (err) {
    nativeState.pushStatus = 'error';
    nativeState.lastError = err?.message || String(err);
  }
}
