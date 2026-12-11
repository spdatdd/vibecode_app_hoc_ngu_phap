import { state } from '../state.js';
import { escapeHtml } from '../utils.js';
import { nativeState, loadTtsVoices } from '../native.js';
import { cloudState } from '../cloud.js';

function renderPushStatusLabel() {
  if (!nativeState.isNative) {
    return 'Chỉ hoạt động trên app Android (Capacitor)';
  }
  switch (nativeState.pushStatus) {
    case 'registered':
      return 'Đã bật thông báo & đăng ký FCM thành công';
    case 'local':
      return state.settings.reminderEnabled
        ? `Đã bật nhắc học (${state.settings.reminderStart} – ${state.settings.reminderEnd})`
        : 'Đã cấp quyền thông báo (nhắc học đang tắt)';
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

function renderCloudSyncStatus() {
  if (cloudState.busy) return 'Đang xử lý đăng nhập...';
  if (cloudState.syncStatus === 'syncing') return 'Đang đồng bộ tiến độ lên đám mây...';
  if (cloudState.syncStatus === 'error') {
    return `Lỗi đồng bộ: ${escapeHtml(cloudState.lastError || 'Không xác định')}`;
  }
  if (cloudState.lastSyncAt) {
    const t = new Date(cloudState.lastSyncAt).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit'
    });
    return `Đã đồng bộ lúc ${t}`;
  }
  return 'Sẵn sàng đồng bộ tiến độ';
}

function renderAccountSection() {
  const user = cloudState.user;
  if (!user) {
    return `
      <div class="settings-group glass cloud-account-card">
        <div class="settings-row">
          <div>
            <div class="settings-label">Tài khoản Google & Đồng bộ tiến độ</div>
            <div class="settings-sub">Đăng nhập Google để lưu và đồng bộ bài đã học, điểm số & câu sai giữa các thiết bị.</div>
            ${cloudState.lastError ? `<div class="cloud-error-text">${escapeHtml(cloudState.lastError)}</div>` : ''}
          </div>
          <button type="button" class="btn google-btn" onclick="signInGoogle()" ${cloudState.busy ? 'disabled' : ''}>
            <span class="google-g" aria-hidden="true">G</span>
            <span>${cloudState.busy ? 'Đang đăng nhập...' : 'Đăng nhập Google'}</span>
          </button>
        </div>
      </div>
    `;
  }

  const initial = escapeHtml((user.displayName || user.email || 'U').trim().charAt(0).toUpperCase());
  return `
    <div class="settings-group glass cloud-account-card">
      <div class="settings-row">
        <div class="cloud-user-info">
          ${user.photoUrl
            ? `<img class="cloud-avatar" src="${escapeHtml(user.photoUrl)}" alt="Avatar" referrerpolicy="no-referrer" />`
            : `<div class="cloud-avatar cloud-avatar-fallback">${initial}</div>`
          }
          <div>
            <div class="settings-label">${escapeHtml(user.displayName || 'Người dùng Google')}</div>
            <div class="settings-sub">${escapeHtml(user.email)}</div>
            <div class="cloud-sync-sub">${renderCloudSyncStatus()}</div>
          </div>
        </div>
        <div class="cloud-actions">
          <button type="button" class="btn btn-sm btn-primary" onclick="syncCloudNow()" ${cloudState.syncStatus === 'syncing' ? 'disabled' : ''}>
            ${cloudState.syncStatus === 'syncing' ? '⏳ Đang đồng bộ...' : '🔄 Đồng bộ ngay'}
          </button>
          <button type="button" class="btn btn-sm" onclick="signOutGoogleAccount()" ${cloudState.busy ? 'disabled' : ''}>
            Đăng xuất
          </button>
        </div>
      </div>
    </div>
  `;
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
        <div style="color:var(--text-muted); font-size:0.9rem;">Giao diện, phát âm & dữ liệu.</div>
      </div>
      <button class="btn" onclick="goHome()">← Về Menu chính</button>
    </div>

    ${renderAccountSection()}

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
          <div class="settings-label">Nhắc nhở học tập</div>
          <div id="reminderStatusSub" class="settings-sub">
            ${state.settings.reminderEnabled
              ? `Đang bật: ${state.settings.reminderStart} – ${state.settings.reminderEnd}`
              : 'Chưa bật nhắc nhở'}
          </div>
        </div>
        <button type="button" id="toggleReminderBtn" class="ios-switch ${state.settings.reminderEnabled ? 'on' : ''}"
          aria-label="Bật tắt nhắc nhở học tập" onclick="toggleStudyReminder()"></button>
      </div>

      <div class="settings-row">
        <div>
          <div class="settings-label">Khoảng thời gian nhắc</div>
          <div class="settings-sub">Chọn khung giờ & tần suất trong ngày</div>
        </div>
        <div class="time-range-controls">
          <div class="time-range-row">
            <span class="time-sep">Từ</span>
            <input type="time" id="reminderStartInput" class="input time-input"
              value="${escapeHtml(state.settings.reminderStart || '08:00')}"
              onchange="setReminderRange(this.value, document.getElementById('reminderEndInput').value)" />
            <span class="time-sep">đến</span>
            <input type="time" id="reminderEndInput" class="input time-input"
              value="${escapeHtml(state.settings.reminderEnd || '21:00')}"
              onchange="setReminderRange(document.getElementById('reminderStartInput').value, this.value)" />
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <select id="reminderIntervalSelect" class="select" onchange="setReminderInterval(this.value)" aria-label="Tần suất nhắc nhở">
              <option value="30" ${state.settings.reminderIntervalMins === 30 ? 'selected' : ''}>Mỗi 30 phút</option>
              <option value="60" ${state.settings.reminderIntervalMins === 60 ? 'selected' : ''}>Mỗi 1 giờ</option>
              <option value="120" ${state.settings.reminderIntervalMins === 120 ? 'selected' : ''}>Mỗi 2 giờ</option>
              <option value="180" ${state.settings.reminderIntervalMins === 180 ? 'selected' : ''}>Mỗi 3 giờ</option>
              <option value="1440" ${state.settings.reminderIntervalMins === 1440 ? 'selected' : ''}>1 lần / ngày</option>
            </select>
            <button type="button" class="btn btn-sm" onclick="testStudyReminder()">🔔 Nhắc thử</button>
          </div>
        </div>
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
          <div class="settings-label" style="color:var(--danger);">Đặt lại dữ liệu</div>
          <div class="settings-sub">Xóa toàn bộ tiến độ và câu sai</div>
        </div>
        <button class="btn btn-danger-soft btn-sm" onclick="resetProgress()">🗑️ Đặt lại</button>
      </div>
    </div>

    <div class="settings-group glass">
      <div class="settings-row">
        <div>
          <div class="settings-label">Nguồn hình minh họa</div>
          <div class="settings-sub">
            Mulberry Symbols © Steve Lee — CC BY-SA 4.0 (mulberrysymbols.org)<br>
            Fluent Emoji © Microsoft — MIT License<br>
            OpenMoji © HfG Schwäbisch Gmünd — CC BY-SA 4.0 (openmoji.org)<br>
            Tabler Icons © Paweł Kuna — MIT License
          </div>
        </div>
      </div>
    </div>
  `;
}
