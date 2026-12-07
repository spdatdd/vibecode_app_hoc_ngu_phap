// Cấu hình Firebase Web SDK (tùy chọn cho chế độ trình duyệt Web).
// Trên Android APK, plugin Capacitor sẽ tự động đọc cấu hình từ:
//   android/app/google-services.json
// Nếu muốn đăng nhập Google & đồng bộ trên cả Web browser, điền thông tin từ
// Firebase Console -> Project Settings -> Your apps -> Web app vào đây.
export const FIREBASE_WEB_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};

export function isFirebaseWebConfigured() {
  return Boolean(
    FIREBASE_WEB_CONFIG.apiKey &&
    FIREBASE_WEB_CONFIG.projectId &&
    FIREBASE_WEB_CONFIG.appId
  );
}
