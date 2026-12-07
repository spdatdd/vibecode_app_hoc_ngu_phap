import { FIREBASE_WEB_CONFIG, isFirebaseWebConfigured } from './firebase-config.js';
const SYNC_META_KEY = 'english_grammar_cloud_meta_v1';
const FIREBASE_JS_VERSION = '11.2.0';

function isNativeApp() {
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  return Boolean(cap?.Plugins?.FirebaseAuthentication);
}

export const cloudState = {
  user: null, // { uid, email, displayName, photoUrl }
  authReady: false,
  busy: false,
  syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'error'
  lastSyncAt: loadLastSyncAt(),
  lastError: ''
};

let webSdk = null;
let syncTimer = null;
let onStateChangeCallback = null;
let onProgressMergedCallback = null;
let getProgressFn = null;

function loadLastSyncAt() {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Number(parsed.lastSyncAt) || 0;
    }
  } catch (e) {}
  return 0;
}

function saveLastSyncAt(ts) {
  cloudState.lastSyncAt = ts;
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify({ lastSyncAt: ts }));
  } catch (e) {}
}

function notifyChange() {
  if (typeof onStateChangeCallback === 'function') {
    onStateChangeCallback(cloudState);
  }
}

function getNativeAuth() {
  return window.Capacitor?.Plugins?.FirebaseAuthentication || null;
}

function getNativeFirestore() {
  return window.Capacitor?.Plugins?.FirebaseFirestore || null;
}

function normalizeUser(raw) {
  if (!raw || !raw.uid) return null;
  return {
    uid: raw.uid,
    email: raw.email || '',
    displayName: raw.displayName || raw.email || 'Người dùng Google',
    photoUrl: raw.photoUrl || raw.photoURL || ''
  };
}

function mapCloudError(err) {
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();
  if (lower.includes('cancel') || lower.includes('12501')) {
    return 'Bạn đã hủy đăng nhập Google.';
  }
  if (lower.includes('10:') || lower.includes('developer_error') || lower.includes('sha')) {
    return 'Thiếu cấu hình SHA-1 hoặc google-services.json trong Firebase Console (lỗi 10 / DEVELOPER_ERROR).';
  }
  if (lower.includes('network') || lower.includes('offline') || lower.includes('unavailable')) {
    return 'Không có kết nối mạng. Tiến độ vẫn được lưu trên máy và sẽ đồng bộ sau.';
  }
  if (lower.includes('permission') || lower.includes('permission-denied')) {
    return 'Firestore chưa cho phép ghi dữ liệu (kiểm tra Firestore Security Rules).';
  }
  return msg || 'Không thể kết nối dịch vụ Google.';
}

async function ensureWebSdk() {
  if (webSdk) return webSdk;
  if (!isFirebaseWebConfigured()) {
    throw new Error('Chưa cấu hình FIREBASE_WEB_CONFIG trong src/js/firebase-config.js cho chế độ Web.');
  }
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_JS_VERSION}`;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`)
  ]);
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_WEB_CONFIG);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);
  webSdk = { auth, db, authMod, fsMod };
  return webSdk;
}

/**
 * Gộp tiến độ local và cloud theo hướng bảo toàn thành tích cao nhất.
 */
export function mergeProgressData(local = {}, remote = {}) {
  const mergedUnits = { ...(remote.units || {}) };
  for (const [key, lu] of Object.entries(local.units || {})) {
    const ru = mergedUnits[key] || {};
    const lScore = typeof lu.bestScore === 'number' ? lu.bestScore : -1;
    const rScore = typeof ru.bestScore === 'number' ? ru.bestScore : -1;
    const bestScore = Math.max(lScore, rScore);
    const lUpdated = Number(lu.updatedAt) || 0;
    const rUpdated = Number(ru.updatedAt) || 0;
    const newer = lUpdated >= rUpdated ? lu : ru;
    mergedUnits[key] = {
      ...ru,
      ...lu,
      learned: Boolean(lu.learned || ru.learned),
      ...(bestScore >= 0 ? { bestScore } : {}),
      ...(newer.lastScore !== undefined ? { lastScore: newer.lastScore } : {}),
      updatedAt: Math.max(lUpdated, rUpdated)
    };
  }

  const mergedWrong = { ...(remote.wrong || {}) };
  for (const [key, lw] of Object.entries(local.wrong || {})) {
    const rw = mergedWrong[key];
    if (!rw || (Number(lw.addedAt) || 0) >= (Number(rw.addedAt) || 0)) {
      mergedWrong[key] = lw;
    }
  }

  const seenHistory = new Set();
  const mergedHistory = [...(local.history || []), ...(remote.history || [])]
    .filter(item => {
      if (!item) return false;
      const sig = `${item.bookId || ''}:${item.unitNumber || ''}:${item.date || ''}:${item.score ?? ''}`;
      if (seenHistory.has(sig)) return false;
      seenHistory.add(sig);
      return true;
    })
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, 100);

  return {
    units: mergedUnits,
    wrong: mergedWrong,
    history: mergedHistory
  };
}

async function readRemoteProgress(uid) {
  const refPath = `users/${uid}`;
  if (isNativeApp()) {
    const fsPlugin = getNativeFirestore();
    if (!fsPlugin) throw new Error('Thiếu plugin FirebaseFirestore.');
    const res = await fsPlugin.getDocument({ reference: refPath });
    return res?.snapshot?.data?.progress || null;
  }
  const { db, fsMod } = await ensureWebSdk();
  const snap = await fsMod.getDoc(fsMod.doc(db, 'users', uid));
  return snap.exists() ? (snap.data()?.progress || null) : null;
}

async function writeRemoteProgress(uid, progress) {
  const refPath = `users/${uid}`;
  const payload = {
    email: cloudState.user?.email || '',
    displayName: cloudState.user?.displayName || '',
    progress: {
      units: progress.units || {},
      wrong: progress.wrong || {},
      history: progress.history || []
    },
    updatedAt: Date.now()
  };

  if (isNativeApp()) {
    const fsPlugin = getNativeFirestore();
    if (!fsPlugin) throw new Error('Thiếu plugin FirebaseFirestore.');
    await fsPlugin.setDocument({
      reference: refPath,
      data: payload,
      merge: true
    });
    return;
  }
  const { db, fsMod } = await ensureWebSdk();
  await fsMod.setDoc(fsMod.doc(db, 'users', uid), payload, { merge: true });
}

export async function syncProgressNow({ mergeRemote = true } = {}) {
  if (!cloudState.user?.uid || typeof getProgressFn !== 'function') return false;
  cloudState.syncStatus = 'syncing';
  cloudState.lastError = '';
  notifyChange();

  try {
    const uid = cloudState.user.uid;
    let current = getProgressFn();

    if (mergeRemote) {
      const remote = await readRemoteProgress(uid);
      if (remote) {
        current = mergeProgressData(current, remote);
        if (typeof onProgressMergedCallback === 'function') {
          onProgressMergedCallback(current);
        }
      }
    }

    await writeRemoteProgress(uid, current);
    cloudState.syncStatus = 'synced';
    saveLastSyncAt(Date.now());
    notifyChange();
    return true;
  } catch (err) {
    cloudState.syncStatus = 'error';
    cloudState.lastError = mapCloudError(err);
    notifyChange();
    return false;
  }
}

export function scheduleCloudSync() {
  if (!cloudState.user?.uid) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncProgressNow({ mergeRemote: false });
  }, 1200);
}

export async function signInWithGoogle() {
  if (cloudState.busy) return false;
  cloudState.busy = true;
  cloudState.lastError = '';
  notifyChange();

  try {
    if (isNativeApp()) {
      const authPlugin = getNativeAuth();
      if (!authPlugin) throw new Error('Thiếu plugin FirebaseAuthentication.');
      let res;
      try {
        res = await authPlugin.signInWithGoogle();
      } catch (credErr) {
        const msg = String(credErr?.message || credErr || '').toLowerCase();
        if (msg.includes('no credentials') || msg.includes('nocredential')) {
          res = await authPlugin.signInWithGoogle({ useCredentialManager: false });
        } else {
          throw credErr;
        }
      }
      cloudState.user = normalizeUser(res?.user);
    } else {
      const { auth, authMod } = await ensureWebSdk();
      const provider = new authMod.GoogleAuthProvider();
      const res = await authMod.signInWithPopup(auth, provider);
      cloudState.user = normalizeUser(res?.user);
    }

    cloudState.busy = false;
    notifyChange();

    if (cloudState.user) {
      await syncProgressNow({ mergeRemote: true });
    }
    return Boolean(cloudState.user);
  } catch (err) {
    cloudState.busy = false;
    cloudState.lastError = mapCloudError(err);
    notifyChange();
    return false;
  }
}

export async function signOutGoogle() {
  if (cloudState.busy) return false;
  clearTimeout(syncTimer);
  cloudState.busy = true;
  cloudState.lastError = '';
  notifyChange();

  try {
    if (isNativeApp()) {
      const authPlugin = getNativeAuth();
      if (authPlugin) await authPlugin.signOut();
    } else if (webSdk) {
      await webSdk.authMod.signOut(webSdk.auth);
    }
    cloudState.user = null;
    cloudState.syncStatus = 'idle';
    cloudState.busy = false;
    notifyChange();
    return true;
  } catch (err) {
    cloudState.busy = false;
    cloudState.lastError = mapCloudError(err);
    notifyChange();
    return false;
  }
}

export async function initCloudSync({ getProgress, onProgressMerged, onStateChange } = {}) {
  getProgressFn = getProgress;
  onProgressMergedCallback = onProgressMerged;
  onStateChangeCallback = onStateChange;

  try {
    if (isNativeApp()) {
      const authPlugin = getNativeAuth();
      if (authPlugin) {
        const res = await authPlugin.getCurrentUser().catch(() => ({ user: null }));
        cloudState.user = normalizeUser(res?.user);
        authPlugin.addListener?.('authStateChange', event => {
          const nextUser = normalizeUser(event?.user);
          const changed = nextUser?.uid !== cloudState.user?.uid;
          cloudState.user = nextUser;
          if (changed && nextUser) {
            syncProgressNow({ mergeRemote: true });
          } else {
            notifyChange();
          }
        }).catch(() => {});
      }
    } else if (isFirebaseWebConfigured()) {
      const { auth, authMod } = await ensureWebSdk();
      authMod.onAuthStateChanged(auth, user => {
        const nextUser = normalizeUser(user);
        const changed = nextUser?.uid !== cloudState.user?.uid;
        cloudState.user = nextUser;
        cloudState.authReady = true;
        if (changed && nextUser) {
          syncProgressNow({ mergeRemote: true });
        } else {
          notifyChange();
        }
      });
    }
  } catch (err) {
    cloudState.lastError = mapCloudError(err);
  }

  cloudState.authReady = true;
  notifyChange();

  if (cloudState.user) {
    syncProgressNow({ mergeRemote: true });
  }
}
