import { state } from '../state.js';
import { escapeHtml } from '../utils.js?v=3';
import { nativeState, loadTtsVoices } from '../native.js?v=3';

function renderPushStatusLabel() {
  if (!nativeState.isNative) {
    return 'Chỉ hoạt động trên app Android (Capacitor)';
  }
  switch (nativeState.pushStatus) {
    case 'registered':
      return 'Đã bật thông báo & đăng ký FCM thành công';
    case 'local':
      return 'Đã bật nhắc học hằng ngày (20:00)';
    case 'granted':
      return 'Đã cấp quyền (đang chờ token FCM...)';
    case 'denied':
      return 'Đã từ chối quyền thông báo (bật lại trong Cài đặt Android)';
    case 'error':
      return `Lỗi: ${nativeState.lastError || 'Không thể bật thông báo'}`;
    default:
      return 'Chưa bật thông báo nhắc học';
  }
}

export function renderSettings() {
  const rate = state.settings.speechRate || 0.95;
  const selectedVoice = state.settings.speechVoice || '';
  if (!nativeState.voicesLoaded) {
    loadTtsVoices(() => {
      if (state.view === 'settings' && typeof window.render === 'function') {
        window.render();
      }
    });
  }
  return `
    <div class="quiz-header">
      <div>
        <h1 style="margin:0; font-size:clamp(1.25rem, 3vw, 1.55rem);">⚙️ Cài đặt</h1>
        <div style="color:var(--text-muted); font-size:0.9rem;">Giao diện, 3D, phát âm & dữ liệu.</div>
      </div>
      <button class="btn" onclick="goHome()">← Về Menu chính</button>
    </div>

    <div class="settings-group glass">
      <div class="settings-row">
        <div>
          <div class="settings-label">Giao diện Tối (Dark Mode)</div>
          <div class="settings-sub">Sáng / Tối</div>
        </div>
        <button type="button" class="ios-switch ${state.theme === 'dark' ? 'on' : ''}"
          aria-label="Bật tắt giao diện tối" onclick="toggleTheme(); render();"></button>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label">Đồ họa 3D Three.js</div>
          <div class="settings-sub">Bật/tắt nền 3D (tắt để tiết kiệm pin)</div>
        </div>
        <button type="button" id="toggle3dBtn" class="ios-switch ${state.settings.enable3d ? 'on' : ''}"
          aria-label="Bật tắt đồ họa 3D" onclick="toggle3dEnabled()"></button>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label">Tốc độ phát âm (TTS)</div>
          <div class="settings-sub">Tốc độ nút 🔊 Nghe</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <div class="segmented-pill">
            <button type="button" class="${rate === 0.75 ? 'active' : ''}" onclick="setSpeechRate(0.75)">0.75x</button>
            <button type="button" class="${rate === 0.95 ? 'active' : ''}" onclick="setSpeechRate(0.95)">0.95x</button>
            <button type="button" class="${rate === 1.15 ? 'active' : ''}" onclick="setSpeechRate(1.15)">1.15x</button>
          </div>
          <button type="button" class="btn btn-sm" onclick="speakText('Practice makes perfect.')">🔊 Nghe thử</button>
        </div>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label">Giọng đọc (TTS Voice)</div>
          <div class="settings-sub">Chọn giọng tiếng Anh (${nativeState.voices.length} giọng khả dụng)</div>
        </div>
        <select class="select" style="max-width: 240px;" onchange="setSpeechVoice(this.value)" aria-label="Chọn giọng đọc TTS">
          <option value="" ${selectedVoice === '' ? 'selected' : ''}>Mặc định hệ thống (en-US)</option>
          ${nativeState.voices.map(v => `
            <option value="${escapeHtml(v.id)}" ${selectedVoice === v.id ? 'selected' : ''}>
              ${escapeHtml(v.name)} (${escapeHtml(v.lang)})
            </option>
          `).join('')}
        </select>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label">Thông báo (Push Notification)</div>
          <div class="settings-sub">${renderPushStatusLabel()}</div>
        </div>
        ${nativeState.isNative
          ? `<button type="button" class="btn btn-sm ${nativeState.pushStatus === 'registered' || nativeState.pushStatus === 'local' ? 'btn-success' : 'btn-primary'}" onclick="enablePushNotifications()">
              ${nativeState.pushStatus === 'registered' || nativeState.pushStatus === 'local' ? '✓ Đã bật' : '🔔 Bật thông báo'}
            </button>`
          : '<span class="badge badge-indigo">Web Mode</span>'
        }
      </div>
    </div>

    <div class="settings-group glass">
      <div class="settings-row">
        <div>
          <div class="settings-label">Sao lưu tiến độ</div>
          <div class="settings-sub">Xuất lịch sử & câu sai (.json)</div>
        </div>
        <button class="btn btn-sm" onclick="exportProgress()">⬇️ Xuất file (.json)</button>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label" style="color:var(--danger);">Đặt lại dữ liệu</div>
          <div class="settings-sub">Xóa toàn bộ tiến độ và câu sai</div>
        </div>
        <button class="btn btn-danger-soft btn-sm" onclick="resetProgress()">🗑️ Đặt lại</button>
      </div>
    </div>
  `;
}
