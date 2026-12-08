import { FIREBASE_WEB_CONFIG, isFirebaseWebConfigured } from './firebase-config.js';
import { mergeProgressData, normalizeProgress, toRemoteVocab } from './progress.js';

export { mergeProgressData };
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
  if (msg.startsWith('DOC_TOO_LARGE')) {
    return 'Dữ liệu tiến độ quá lớn để đồng bộ (vượt giới hạn 1 MB của Firestore). Tiến độ vẫn được lưu trên máy.';
  }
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

// Bỏ các field tùy chọn khi rỗng để document vẫn hợp lệ với rules cũ.
function toRemoteProgress(progress) {
  const p = normalizeProgress(progress);
  const out = { units: p.units, wrong: p.wrong, history: p.history };
  if (Object.keys(p.deletedWrong).length) out.deletedWrong = p.deletedWrong;
  if (p.resetAt > 0) out.resetAt = p.resetAt;
  const v = p.vocab;
  if (Object.keys(v.words).length || Object.keys(v.unitsDone).length || v.history.length || v.streak.lastDate) {
    out.vocab = toRemoteVocab(v);
  }
  return out;
}

// Firestore giới hạn 1 MB / document; chừa khoảng an toàn cho phần overhead.
const MAX_DOC_BYTES = 900 * 1024;

async function writeRemoteProgress(uid, progress) {
  const refPath = `users/${uid}`;
  const payload = {
    email: cloudState.user?.email || '',
    displayName: cloudState.user?.displayName || '',
    progress: toRemoteProgress(progress),
    updatedAt: Date.now()
  };
  const approxBytes = new Blob([JSON.stringify(payload)]).size;
  if (approxBytes > MAX_DOC_BYTES) {
    throw new Error(`DOC_TOO_LARGE:${approxBytes}`);
  }

  if (isNativeApp()) {
    const fsPlugin = getNativeFirestore();
    if (!fsPlugin) throw new Error('Thiếu plugin FirebaseFirestore.');
    await fsPlugin.setDocument({
      reference: refPath,
      data: payload,
      // Ghi đè toàn bộ: merge:true của Firestore gộp map lồng nhau theo từng key,
      // khiến các mục đã xóa (câu sai, reset) không bao giờ bị xóa trên cloud.
      merge: false
    });
    return;
  }
  const { db, fsMod } = await ensureWebSdk();
  await fsMod.setDoc(fsMod.doc(db, 'users', uid), payload);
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
      // Đọc lại tiến độ local SAU khi await để không làm mất thay đổi xảy ra trong lúc chờ mạng.
      const local = getProgressFn();
      current = remote ? mergeProgressData(local, remote) : normalizeProgress(local);
      if (JSON.stringify(current) !== JSON.stringify(local) && typeof onProgressMergedCallback === 'function') {
        onProgressMergedCallback(current);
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
    // Luôn đọc + gộp trước khi ghi vì ghi là ghi đè toàn bộ document.
    syncProgressNow({ mergeRemote: true });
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
