/**
 * Zero-cost Multi-Object Semantic Flat Editorial SVG Scene Engine
 * Detects ALL objects/items mentioned in each example (EN + VI) and renders them together
 * in non-overlapping slots with setting, character(s)/pet, tense pill, and speech bubble.
 * Prefers curated raster illustrations from example-images.json when available.
 */
import { EXAMPLE_IMAGES } from './state.js';

const SHIRT_PALETTES = ['#3b82f6', '#fb7185', '#10b981', '#f59e0b', '#6366f1', '#0ea5e9', '#ea580c'];
const SKIN_TONES = ['#fed7aa', '#fde68a', '#f5d0a9', '#e5b887'];
const HAIR_COLORS = ['#1e293b', '#7c2d12', '#334155', '#451a03'];
const INK = '#1e293b';

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// JavaScript's \b only knows ASCII letters, so "căn" would match "ăn" and "không" would match "ô".
// uni() rewrites \b as a Unicode-aware word boundary (cached per pattern).
const W = '[\\p{L}\\p{N}_]';
const UNI_BOUNDARY = `(?:(?<!${W})(?=${W})|(?<=${W})(?!${W}))`;
const UNI_CACHE = new Map();
function uni(re) {
  let r = UNI_CACHE.get(re.source);
  if (!r) {
    r = new RegExp(re.source.replace(/\\b/g, UNI_BOUNDARY), re.flags.replace('u', '') + 'u');
    UNI_CACHE.set(re.source, r);
  }
  return r;
}

function detectPose(ctx, isQuestion, isNeg) {
  if (uni(/\b(rain|raining|umbrella|mưa|ô(?! tô| nhiễm)|dù)\b/).test(ctx)) return 'umbrella';
  if (uni(/\b(run|running|jog|jogging|hurry|chạy|vội)\b/).test(ctx)) return 'run';
  if (uni(/\b(laptop|computer|email|write|writing|homework|exam|study|studying|work|working|desk|office|eat|eating|dinner|lunch|breakfast|viết|học|làm việc|ăn)\b/).test(ctx)) return 'desk';
  if (uni(/\b(look|there's|there is|there are|here's|nhìn|kìa)\b/).test(ctx)) return 'point';
  if (isQuestion) return 'question';
  if (isNeg) return 'sad';
  return 'stand';
}

// Facial expressions for vocabulary scenes (word meaning → mood). Local head coords: centre (0,-4), r 13.5.
const ln = (d, w = 1.3, color = INK) => `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const DOT_EYES = (r = 1.4) => `<circle cx="-4.2" cy="-3" r="${r}" fill="#0f172a"/><circle cx="4.2" cy="-3" r="${r}" fill="#0f172a"/>`;
const MOOD_FACES = {
  happy: {
    brow: ln('M-7 -8.5q3 -2 5 0M2 -8.5q3 -2 5 0', 1.1),
    eyes: ln('M-6 -2.5q1.8 -2.2 3.6 0M2.4 -2.5q1.8 -2.2 3.6 0', 1.4),
    mouth: `<path d="M-4.5 2.2q4.5 5.5 9 0Z" fill="#7f1d1d" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`,
    deco: `<path d="M14 -19c0-2.4 3.4-3.2 4.4-1 1-2.2 4.4-1.4 4.4 1 0 3.2-4.4 5.6-4.4 5.6s-4.4-2.4-4.4-5.6Z" fill="#fb7185"/>`
  },
  sad: {
    brow: ln('M-7 -7l4 -1.6M7 -7l-4 -1.6', 1.2),
    eyes: DOT_EYES(),
    mouth: ln('M-3.5 5.5q3.5 -3 7 0', 1.4),
    deco: `<path d="M-5.5 0.5q1.4 2.6 0 4q-1.4 -1.4 0 -4Z" fill="#38bdf8"/>`
  },
  angry: {
    brow: ln('M-8 -9.5l5.5 2.8M8 -9.5l-5.5 2.8', 1.8),
    eyes: DOT_EYES(1.5),
    mouth: ln('M-3.5 5.2q3.5 -2 7 0', 1.6),
    deco: `${ln('M12 -21q2.5 2 0 4.5M17.5 -21q-2.5 2 0 4.5M12 -21q2.8 -2.4 5.5 0M12 -16.5q2.8 2.4 5.5 0', 1.6, '#ef4444')}`
  },
  surprised: {
    brow: ln('M-7.5 -10.5q3 -2.4 5.5 0M2 -10.5q3 -2.4 5.5 0', 1.2),
    eyes: `<circle cx="-4.2" cy="-3" r="2.3" fill="#fff" stroke="${INK}" stroke-width="0.9"/><circle cx="4.2" cy="-3" r="2.3" fill="#fff" stroke="${INK}" stroke-width="0.9"/>${DOT_EYES(1.1)}`,
    mouth: `<ellipse cx="0" cy="5" rx="2.4" ry="3.2" fill="#7f1d1d" stroke="${INK}" stroke-width="1"/>`,
    deco: `<text x="15" y="-13" font-size="14" font-weight="900" fill="#f59e0b" font-family="system-ui,sans-serif">!</text>`
  },
  scared: {
    brow: ln('M-7.5 -7l4.5 -2.6M7.5 -7l-4.5 -2.6', 1.3),
    eyes: `<circle cx="-4.2" cy="-3" r="2" fill="#fff" stroke="${INK}" stroke-width="0.9"/><circle cx="4.2" cy="-3" r="2" fill="#fff" stroke="${INK}" stroke-width="0.9"/>${DOT_EYES(0.9)}`,
    mouth: ln('M-4.5 5.2q1.1 -1.6 2.2 0t2.2 0t2.2 0t2.2 0', 1.3),
    deco: `<path d="M13 -12q2.6 4.4 0 7q-2.6 -2.6 0 -7Z" fill="#38bdf8"/><path d="M17.5 -18q2 3.4 0 5.4q-2 -2 0 -5.4Z" fill="#7dd3fc"/>`
  },
  tired: {
    brow: ln('M-7 -7.5h5M2 -7.5h5', 1.1),
    eyes: ln('M-6 -2.6q1.8 1.4 3.6 0M2.4 -2.6q1.8 1.4 3.6 0', 1.4),
    mouth: ln('M-2.2 5h4.4', 1.4),
    deco: `<text x="12" y="-12" font-size="9" font-weight="800" fill="#6366f1" font-family="system-ui,sans-serif">z</text><text x="17" y="-19" font-size="11" font-weight="800" fill="#6366f1" font-family="system-ui,sans-serif">Z</text>`
  },
  thinking: {
    brow: ln('M-7 -8q3 -1.5 5 0M2.2 -9.8l5 -1.4', 1.2),
    eyes: DOT_EYES(),
    mouth: ln('M-1.5 4.8q2.2 1 4.6 -0.8', 1.4),
    deco: `<circle cx="13" cy="-12" r="1.3" fill="#94a3b8"/><circle cx="16" cy="-15.5" r="1.7" fill="#94a3b8"/><text x="17" y="-17" font-size="12" font-weight="900" fill="#6366f1" font-family="system-ui,sans-serif">?</text>`
  }
};

function drawPerson(cx, cy, { shirt, skin, hair, female = false, scale = 1, sad = false, pose = 'stand', mood = null }) {
  const lean = pose === 'run' ? 'rotate(8)' : '';
  const face = MOOD_FACES[mood];
  const brow = face ? face.brow : sad
    ? `<path d="M-7 -7.5l4 1.5M7 -7.5l-4 1.5" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`
    : `<path d="M-7 -7.5q3 -1.5 5 0M2 -7.5q3 -1.5 5 0" stroke="${INK}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  const mouth = face ? face.mouth : sad
    ? `<path d="M-3 4.5c2-2 4-2 6 0" stroke="${INK}" stroke-width="1.35" stroke-linecap="round" fill="none"/>`
    : `<path d="M-3.5 3.2c2 2.4 5 2.4 7 0" stroke="${INK}" stroke-width="1.35" stroke-linecap="round" fill="none"/>`;
  const eyes = face ? face.eyes : DOT_EYES();

  let limbs = '';
  let extra = '';
  if (pose === 'run') {
    limbs = `
      <path d="M-12 22l-10 9 7 4" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12 20l11 -7 5 5" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M-6 40l-12 14M6 40l14 11" stroke="#334155" stroke-width="5.5" stroke-linecap="round"/>
    `;
  } else if (pose === 'umbrella') {
    limbs = `
      <path d="M12 22l10 -12" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M12 22l10 -12" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M-13 22l-3 14" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-6 41v12M6 41v12" stroke="#334155" stroke-width="5.2" stroke-linecap="round"/>
    `;
    extra = `
      <path d="M22 10V-32" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M-8 -30a30 22 0 0 1 60 0Z" fill="#334155" stroke="${INK}" stroke-width="1.4"/>
    `;
  } else if (pose === 'desk') {
    limbs = `
      <path d="M-12 22l6 12h8M12 22l-4 12h-8" fill="none" stroke="${skin}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="-28" y="34" width="56" height="6" rx="2" fill="#d97706" stroke="${INK}" stroke-width="1.3"/>
      <rect x="-24" y="40" width="5" height="14" fill="#92400e" stroke="${INK}" stroke-width="1.1"/>
      <rect x="19" y="40" width="5" height="14" fill="#92400e" stroke="${INK}" stroke-width="1.1"/>
    `;
  } else if (pose === 'point') {
    limbs = `
      <path d="M13 20l18 -4" fill="none" stroke="${skin}" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M13 20l18 -4" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M-13 22l-3 14" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-6 41v12M6 41v12" stroke="#334155" stroke-width="5.2" stroke-linecap="round"/>
    `;
  } else if (pose === 'question') {
    limbs = `
      <path d="M13 22l9 -11" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-13 22l-3 14" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-6 41v12M6 41v12" stroke="#334155" stroke-width="5.2" stroke-linecap="round"/>
    `;
  } else {
    limbs = `
      <path d="M-14 22l-3 14M14 22l3 14" fill="none" stroke="${skin}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-6 41v12M6 41v12" stroke="#334155" stroke-width="5.2" stroke-linecap="round"/>
    `;
  }

  return `
    <g transform="translate(${cx},${cy}) scale(${scale}) ${lean}">
      <ellipse cx="0" cy="54" rx="22" ry="4.5" fill="rgba(15,23,42,0.08)"/>
      ${limbs}
      <path d="M-21 42c0-17 9-26 21-26s21 9 21 26Z" fill="${shirt}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M-5 16l5 5 5-5" fill="#ffffff" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
      <rect x="-3.5" y="8" width="7" height="9" rx="3" fill="${skin}" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="0" cy="-4" r="13.5" fill="${skin}" stroke="${INK}" stroke-width="1.4"/>
      ${female
        ? `<path d="M-14 -5c0-14 10-18 19-15 8 2 11 10 10 24-4-10-8-15-15-15s-10 5-14 6Z" fill="${hair}" stroke="${INK}" stroke-width="1.2"/>`
        : `<path d="M-13.5 -6c2-11 25-11 27 0-4-4-23-4-27 0Z" fill="${hair}" stroke="${INK}" stroke-width="1.2"/>`
      }
      <circle cx="-6.5" cy="0" r="2.2" fill="#fda4af" fill-opacity="0.35"/>
      <circle cx="6.5" cy="0" r="2.2" fill="#fda4af" fill-opacity="0.35"/>
      ${brow}
      ${eyes}
      ${mouth}
      ${extra}
      ${face ? face.deco : ''}
    </g>
  `;
}

// Reusable centered object icons (local coords roughly [-24..24, -22..22])
const PROP_CATALOG = [
  {
    id: 'sun_weather',
    re: /\b(sun|sunny|sunshine|hot|warm|summer|nắng|mặt trời|nóng|mùa hè)\b/,
    draw: () => `<circle cx="0" cy="0" r="11" fill="#facc15"/><path d="M0 -18v4M0 14v4M-18 0h4M14 0h4M-13 -13l3 3M10 10l3 3M13 -13l-3 3M-10 10l-3 3" stroke="#eab308" stroke-width="2.4" stroke-linecap="round"/>`
  },
  {
    id: 'rain_cloud',
    re: /\b(rain|raining|rainy|cloud|cloudy|storm|weather|mưa|mây|bão|thời tiết)\b/,
    draw: () => `<path d="M-14 2a9 9 0 0 1 2-17.5 11 11 0 0 1 21 2A7.5 7.5 0 0 1 16 2H-14Z" fill="#cbd5e1" stroke="#64748b" stroke-width="1.4"/><path d="M-9 7l-2 7M0 7l-2 7M9 7l-2 7" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>`
  },
  {
    id: 'snow_weather',
    re: /\b(snow|snowing|snowy|cold|freeze|freezing|winter|ice|tuyết|lạnh|đóng băng|mùa đông)\b/,
    draw: () => `<path d="M0 -14v28M-14 0h28M-10 -10l20 20M10 -10l-20 20" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><circle cx="0" cy="0" r="3" fill="#0284c7"/>`
  },
  {
    id: 'wind_weather',
    re: /\b(wind|windy|blow|blowing|gió|thổi)\b/,
    draw: () => `<path d="M-18 -6h26a5 5 0 1 0-5-5M-18 3h30a5 5 0 1 1-5 5M-18 11h18" stroke="#64748b" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
  },
  {
    id: 'umbrella',
    re: /\b(umbrella|ô(?! tô| nhiễm)|dù)\b/,
    draw: () => `<path d="M0 -8v26a3 3 0 0 1-6 0" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M-24 -6a24 20 0 0 1 48 0H-24Z" fill="#0f172a"/>`
  },
  {
    id: 'shoes',
    re: /\b(shoe|shoes|sneaker|boot|boots|giày|dép)\b/,
    draw: () => `<path d="M-22 8h18c3 0 4 4 2 6h-22v-6c0-4 3-8 6-8l5 5 5-2 4 5Z" fill="#2563eb"/><path d="M-24 14h24v3h-24Z" fill="#ffffff"/><path d="M4 8h18c3 0 4 4 2 6H2v-6c0-4 3-8 6-8l5 5 5-2 4 5Z" fill="#1d4ed8"/><path d="M2 14h24v3H2Z" fill="#ffffff"/>`
  },
  {
    id: 'coffee',
    re: /\b(coffee|tea|cup|mug|cafe|cà phê|trà|tách|cốc)\b/,
    draw: () => `<path d="M-14 -4h24v15a10 10 0 0 1-20 0V-4Z" fill="#78350f"/><path d="M10 -1h5a4.5 4.5 0 0 1 0 9h-5" stroke="#78350f" stroke-width="2.6" fill="none"/><path d="M-6 -14c0 3 3 3 3 6M2 -15c0 3 3 3 3 6" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" fill="none"/>`
  },
  {
    id: 'water',
    // bare "nước" also means "country", so only drink phrases count
    re: /\b(water|milk|juice|drink|bottle|glass|nước uống|nước lọc|nước khoáng|nước ép|uống nước|đồ uống|sữa|chai|ly)\b/,
    draw: () => `<path d="M-10 -14h20l-3 30h-14l-3-30Z" fill="#ffffff" fill-opacity="0.7" stroke="#64748b" stroke-width="1.8"/><path d="M-8 0h16l-2 15h-12l-2-15Z" fill="#38bdf8" fill-opacity="0.7"/>`
  },
  {
    id: 'food',
    re: /\b(eat|eating|food|dinner|lunch|breakfast|hungry|soup|cake|pizza|bread|meal|apple|pasta|ăn|đói|bánh|cơm|phở|súp)\b/,
    draw: () => `<ellipse cx="0" cy="8" rx="22" ry="7" fill="#ffffff" stroke="#94a3b8" stroke-width="1.6"/><path d="M-13 6c5-7 10-6 14-2 5-5 10-4 13 2" stroke="#f97316" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="-6" cy="2" r="2.5" fill="#ef4444"/><circle cx="7" cy="2" r="2.5" fill="#22c55e"/>`
  },
  {
    id: 'ferry',
    re: /\b(ferry|boat|ship|yacht|phà|thuyền|tàu thủy)\b/,
    draw: () => `<path d="M-24 6h48l-7 12h-34l-7-12Z" fill="#0284c7"/><rect x="-14" y="-6" width="28" height="12" rx="3" fill="#ffffff" stroke="#cbd5e1"/><rect x="-8" y="-12" width="12" height="6" rx="2" fill="#f59e0b"/><rect x="-9" y="-2" width="6" height="5" fill="#38bdf8"/><rect x="3" y="-2" width="6" height="5" fill="#38bdf8"/>`
  },
  {
    id: 'train',
    re: /\b(train|subway|metro|railway|station|tàu hỏa|ga tàu)\b/,
    draw: () => `<rect x="-24" y="-10" width="48" height="22" rx="6" fill="#0ea5e9"/><rect x="-18" y="-5" width="12" height="8" rx="2" fill="#bae6fd"/><rect x="-2" y="-5" width="12" height="8" rx="2" fill="#bae6fd"/><rect x="14" y="-5" width="6" height="8" rx="2" fill="#bae6fd"/><circle cx="-14" cy="14" r="4" fill="#1e293b"/><circle cx="14" cy="14" r="4" fill="#1e293b"/>`
  },
  {
    id: 'bus_car',
    re: /\b(bus|car|taxi|drive|driving|traffic|xe buýt|ô tô|xe hơi|lái xe)\b/,
    draw: () => `<path d="M-22 2l5-12h30l6 12v10h-41V2Z" fill="#ef4444"/><rect x="-14" y="-7" width="12" height="8" rx="1.5" fill="#bae6fd"/><rect x="2" y="-7" width="12" height="8" rx="1.5" fill="#bae6fd"/><circle cx="-12" cy="13" r="5" fill="#1e293b"/><circle cx="12" cy="13" r="5" fill="#1e293b"/>`
  },
  {
    id: 'bike',
    re: /\b(bike|bicycle|cycle|cycling|xe đạp)\b/,
    draw: () => `<circle cx="-14" cy="10" r="9" fill="none" stroke="#1e293b" stroke-width="2.5"/><circle cx="14" cy="10" r="9" fill="none" stroke="#1e293b" stroke-width="2.5"/><path d="M-14 10l10-12h12l6 12M-4 -2l-4-6" stroke="#3b82f6" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
  },
  {
    id: 'plane',
    re: /\b(plane|airplane|flight|airport|fly|flying|máy bay|sân bay|chuyến bay)\b/,
    draw: () => `<path d="M-24 2l44-12-8 10 14 6-46 6-4-10Z" fill="#38bdf8"/><path d="M-8 -2l10-12 6 2-6 10" fill="#0284c7"/>`
  },
  {
    id: 'suitcase_passport',
    re: /\b(passport|suitcase|luggage|bag|backpack|ticket|hộ chiếu|vali|hành lý|túi|vé)\b/,
    draw: () => `<rect x="-16" y="-10" width="32" height="26" rx="5" fill="#0284c7"/><path d="M-7 -10v-6h14v6" stroke="#0369a1" stroke-width="2.5" fill="none"/><rect x="-8" y="-2" width="16" height="12" rx="2" fill="#fde047"/>`
  },
  {
    id: 'clock',
    re: /\b(clock|watch|time|late|early|hour|minute|o'clock|a\.m\.|p\.m\.|đồng hồ|giờ|muộn|trễ)\b/,
    draw: () => `<circle cx="0" cy="0" r="18" fill="#ffffff" stroke="#3b82f6" stroke-width="2.6"/><path d="M0 0V-10M0 0l8 5" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>`
  },
  {
    id: 'book',
    re: /\b(book|books|notebook|novel|story|library|read|reading|sách|truyện|thư viện|đọc)\b/,
    draw: () => `<rect x="-18" y="-12" width="18" height="24" rx="2" fill="#3b82f6"/><rect x="0" y="-12" width="18" height="24" rx="2" fill="#60a5fa"/><rect x="-15" y="-9" width="12" height="18" fill="#ffffff"/><rect x="3" y="-9" width="12" height="18" fill="#ffffff"/><path d="M-12 -4h7M-12 1h7M6 -4h7M6 1h7" stroke="#94a3b8" stroke-width="1.6"/>`
  },
  {
    id: 'laptop',
    re: /\b(laptop|computer|software|developer|email|website|internet|máy tính|lập trình)\b/,
    draw: () => `<rect x="-20" y="-14" width="40" height="24" rx="3" fill="#1e293b"/><rect x="-16" y="-10" width="32" height="16" rx="1.5" fill="#38bdf8" fill-opacity="0.35"/><path d="M-24 10h48l-3 5h-42l-3-5Z" fill="#94a3b8"/>`
  },
  {
    id: 'phone',
    re: /\b(phone|mobile|smartphone|call|calling|điện thoại|gọi)\b/,
    draw: () => `<rect x="-11" y="-18" width="22" height="36" rx="4" fill="#1e293b"/><rect x="-8" y="-13" width="16" height="25" rx="2" fill="#38bdf8"/><circle cx="0" cy="14.5" r="1.5" fill="#94a3b8"/>`
  },
  {
    id: 'camera',
    re: /\b(camera|photo|picture|máy ảnh|ảnh(?! hưởng)|chụp)\b/,
    draw: () => `<rect x="-20" y="-10" width="40" height="26" rx="6" fill="#334155"/><rect x="-8" y="-15" width="14" height="5" rx="2" fill="#475569"/><circle cx="0" cy="3" r="8" fill="#38bdf8" stroke="#ffffff" stroke-width="2.2"/>`
  },
  {
    id: 'tv',
    re: /\b(tv|television|movie|film|cinema|tivi|phim)\b/,
    draw: () => `<rect x="-22" y="-14" width="44" height="28" rx="4" fill="#1e293b"/><rect x="-18" y="-10" width="36" height="20" rx="2" fill="#38bdf8" fill-opacity="0.35"/><path d="M-8 14l-3 5h22l-3-5" fill="#475569"/>`
  },
  {
    id: 'music',
    re: /\b(guitar|piano|music|song|sing|concert|nhạc|đàn|hát)\b/,
    draw: () => `<path d="M-6 -14v22a6 6 0 1 1-4-5.6V-10l20-5v20a6 6 0 1 1-4-5.6V-18l-12 4Z" fill="#a855f7"/>`
  },
  {
    id: 'sport',
    re: /\b(badminton|tennis|football|soccer|ball|sport|swim|swimming|pool|cầu lông|bóng|bơi)\b/,
    draw: () => `<circle cx="-8" cy="-4" r="12" fill="none" stroke="#16a34a" stroke-width="2.6"/><path d="M-8 8v12" stroke="#15803d" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="4" r="7" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>`
  },
  {
    id: 'window',
    re: /\b(window|cold|snow|cửa sổ|lạnh|tuyết)\b/,
    draw: () => `<rect x="-18" y="-18" width="36" height="36" rx="4" fill="#bae6fd" stroke="#64748b" stroke-width="2.2"/><path d="M0 -18v36M-18 0h36" stroke="#ffffff" stroke-width="2.4"/>`
  },
  {
    id: 'door',
    re: /\b(door|gate|cửa|cổng)\b/,
    draw: () => `<rect x="-13" y="-18" width="26" height="38" rx="3" fill="#9a3412" stroke="#78350f" stroke-width="2"/><circle cx="7" cy="2" r="2.2" fill="#fbbf24"/>`
  },
  {
    id: 'sofa_bed',
    re: /\b(sofa|couch|chair|bed|sleep|room|hotel|ghế|giường|ngủ|phòng|khách sạn)\b/,
    draw: () => `<rect x="-22" y="-4" width="44" height="18" rx="5" fill="#6366f1"/><rect x="-18" y="-12" width="36" height="10" rx="4" fill="#818cf8"/><rect x="-24" y="0" width="6" height="16" rx="2" fill="#4f46e5"/><rect x="18" y="0" width="6" height="16" rx="2" fill="#4f46e5"/>`
  },
  {
    id: 'kitchen',
    re: /\b(kitchen|cook|cooking|stove|pan|pot|bếp|nấu ăn|nồi|chảo)\b/,
    draw: () => `<rect x="-18" y="-2" width="36" height="18" rx="4" fill="#64748b"/><path d="M-22 2h44" stroke="#334155" stroke-width="3" stroke-linecap="round"/><path d="M-7 -12c0 3 3 3 3 6M2 -14c0 3 3 3 3 6M10 -11c0 3 3 3 3 6" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" fill="none"/>`
  },
  {
    id: 'shop_cafe',
    re: /\b(shop|store|cafe|coffee shop|restaurant|market|bakery|cửa hàng|quán|nhà hàng|chợ|siêu thị)\b/,
    draw: () => `<rect x="-18" y="-6" width="36" height="24" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/><path d="M-20 -6h40l-3 9h-34l-3-9Z" fill="#ea580c"/><rect x="-12" y="6" width="12" height="9" rx="1.5" fill="#bae6fd"/><rect x="4" y="6" width="8" height="12" rx="1" fill="#9a3412"/>`
  },
  {
    id: 'bridge_river',
    re: /\b(bridge|river|lake|beach|sea|ocean|coast|coastal|(?<!yêu )cầu(?! thang| thủ| lông| hôn| xin| nguyện| cứu)|sông|hồ|biển|bờ biển)\b/,
    draw: () => `<path d="M-22 10c8-4 14 4 22 0s14 4 22 0v8h-44Z" fill="#38bdf8"/><path d="M-20 8a20 16 0 0 1 40 0" stroke="#64748b" stroke-width="3.5" fill="none"/><path d="M-22 -2h44" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/>`
  },
  {
    id: 'clothes',
    re: /\b(coat|jacket|shirt|dress|hat|cap|wear|wearing|clothes|áo|váy|mũ|nón|mặc)\b/,
    draw: () => `<path d="M-16 -10l7-4h18l7 4-4 10-5-2v18h-18V-2l-5 2-4-10Z" fill="#6366f1"/><path d="M-6 -14a6 5 0 0 0 12 0" stroke="#ffffff" stroke-width="1.8" fill="none"/>`
  },
  {
    id: 'pen_paper',
    re: /\b(pen|pencil|write|writing|homework|exam|test|paper|bút|viết|bài tập|kiểm tra|giấy)\b/,
    draw: () => `<rect x="-16" y="-14" width="24" height="30" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="1.6"/><path d="M-10 -6h12M-10 0h12M-10 6h8" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/><path d="M8 10l12-20 4 3-12 20-5 2 1-5Z" fill="#f59e0b"/>`
  },
  {
    id: 'house',
    re: /\b(home|house|apartment|flat|nhà|căn hộ)\b/,
    draw: () => `<path d="M-18 -2l18-14 18 14v20h-36V-2Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.8"/><path d="M-21 0L0-17 21 0" stroke="#ef4444" stroke-width="3.6" stroke-linecap="round" fill="none"/><rect x="-5" y="4" width="10" height="14" rx="1.5" fill="#9a3412"/>`
  },
  {
    id: 'office_bldg',
    re: /\b(office|company|building|museum|school|university|văn phòng|công ty|bảo tàng|trường)\b/,
    draw: () => `<rect x="-18" y="-18" width="36" height="36" rx="4" fill="#475569"/><rect x="-11" y="-11" width="8" height="8" rx="1" fill="#bae6fd"/><rect x="3" y="-11" width="8" height="8" rx="1" fill="#fde68a"/><rect x="-11" y="1" width="8" height="8" rx="1" fill="#bae6fd"/><rect x="3" y="1" width="8" height="8" rx="1" fill="#bae6fd"/>`
  },
  {
    id: 'tree_mountain',
    re: /\b(tree|park|garden|forest|mountain|hill|flower|cây|công viên|vườn|núi|hoa)\b/,
    draw: () => `<path d="M-22 16L-6 -14 10 16Z" fill="#64748b"/><path d="M-6 16L10 -8 24 16Z" fill="#94a3b8"/><circle cx="14" cy="2" r="10" fill="#22c55e"/><rect x="12" y="10" width="4" height="8" fill="#78350f"/>`
  },
  {
    id: 'money',
    re: /\b(money|pay|price|dollar|euro|coin|expensive|cheap|shop|store|buy|tiền|mua|giá|cửa hàng)\b/,
    draw: () => `<rect x="-20" y="-10" width="40" height="22" rx="4" fill="#22c55e"/><circle cx="0" cy="1" r="6" fill="#dcfce7"/><circle cx="0" cy="1" r="2.5" fill="#16a34a"/>`
  },
  {
    id: 'key',
    re: /\b(key|keys|lock|chìa khóa|khóa)\b/,
    draw: () => `<circle cx="-10" cy="0" r="8" fill="none" stroke="#eab308" stroke-width="3.5"/><path d="M-2 0h22v6M12 0v5" stroke="#eab308" stroke-width="3" stroke-linecap="round" fill="none"/>`
  },
  {
    id: 'letter_gift',
    re: /\b(letter|card|envelope|mail|gift|present|birthday|thư|quà|sinh nhật)\b/,
    draw: () => `<rect x="-18" y="-12" width="36" height="24" rx="4" fill="#ffffff" stroke="#ef4444" stroke-width="2"/><path d="M-18 -10L0 3 18-10" stroke="#ef4444" stroke-width="2" fill="none"/>`
  },
  {
    id: 'medical',
    re: /\b(hospital|doctor|nurse|medicine|sick|ill|toothache|headache|pain|bệnh viện|bác sĩ|y tá|ốm|đau|thuốc)\b/,
    draw: () => `<rect x="-16" y="-16" width="32" height="32" rx="8" fill="#ffffff" stroke="#fecaca" stroke-width="2"/><path d="M0 -8v16M-8 0h16" stroke="#ef4444" stroke-width="4.5" stroke-linecap="round"/>`
  },
  {
    id: 'cat',
    re: /\b(cat|kitten|mèo)\b/,
    draw: () => `<ellipse cx="2" cy="8" rx="15" ry="9" fill="#f97316"/><circle cx="-10" cy="-1" r="8" fill="#f97316"/><path d="M-16 -6l2-7 5 5M-8 -6l4-5 2 7" fill="#f97316"/><circle cx="-13" cy="-2" r="1.2" fill="#0f172a"/><circle cx="-7" cy="-2" r="1.2" fill="#0f172a"/>`
  },
  {
    id: 'dog',
    re: /\b(dog|puppy|chó)\b/,
    draw: () => `<ellipse cx="2" cy="8" rx="16" ry="9" fill="#b45309"/><circle cx="-10" cy="-2" r="8.5" fill="#b45309"/><ellipse cx="-17" cy="0" rx="3" ry="6" fill="#78350f"/><circle cx="-12" cy="-3" r="1.2" fill="#0f172a"/>`
  }
];

for (const item of PROP_CATALOG) item.re = uni(item.re);

function detectAllProps(ctx, focus = '') {
  const matched = [];
  // Props named by the focus text (a vocabulary word + its meaning) come first.
  if (focus) for (const item of PROP_CATALOG) {
    if (item.re.test(focus) && matched.length < 3) matched.push(item);
  }
  for (const item of PROP_CATALOG) {
    if (matched.length >= 3) break;
    if (!matched.includes(item) && item.re.test(ctx)) matched.push(item);
  }
  return matched;
}

export function hasExampleVisual(bookId, unit) {
  return Boolean(bookId && unit);
}

function analyzeSentenceContext(enLow, viLow) {
  const ctx = `${enLow} ${viLow}`;
  const hasHuman = uni(/\b(i|i'm|you|you're|he|he's|she|she's|we|we're|they|they're|my|our|his|her|their|tom|mary|john|anna|peter|lisa|sister|brother|mother|father|parents|friend|friends|student|students|teacher|kid|kids|children|people|person|man|woman|boy|girl|tôi|bạn|anh|chị|cô ấy|anh ấy|chúng tôi|họ|bố|mẹ|em|bạn bè|học sinh|giáo viên)\b/).test(ctx);
  const hasAnimal = uni(/\b(cat|kitten|dog|puppy|bird|fish|mèo|chó|chim|cá)\b/).test(ctx);
  const hasVehicle = uni(/\b(train|bus|car|taxi|plane|airplane|flight|ferry|boat|ship|bike|bicycle|tàu|xe buýt|ô tô|máy bay|phà|xe đạp)\b/).test(ctx);

  let subject = 'person';
  if (hasAnimal && !hasHuman) subject = 'animal';
  else if (uni(/\b(it's raining|it is raining|it's snowing|it's sunny|it's cold|it's hot|the sun|the weather|the wind|trời mưa|trời nắng|thời tiết)\b/).test(ctx) && !hasHuman) subject = 'weather';
  else if (hasVehicle && !hasHuman) subject = 'vehicle';
  else if (uni(/^(there|this|that|these|those|the )\b/).test(enLow) && !hasHuman) subject = 'place_thing';
  else if (uni(/\b(we|we're|they|they're|our|friends|parents|visitors|students|people|children|kids|drivers|us|them|bạn bè|chúng tôi|họ|bố mẹ|trẻ em|các bạn)\b/).test(ctx)) subject = 'plural';

  let setting = 'default';
  if (uni(/\b(rain|raining|umbrella|storm|mưa|ô(?! tô| nhiễm)|dù)\b/).test(ctx)) setting = 'rain';
  else if (uni(/\b(night|moon|star|evening|dark|tonight|tối|đêm)\b/).test(ctx)) setting = 'night';
  else if (uni(/\b(swim|swimming|pool|beach|sea|ocean|ferry|boat|ship|river|lake|bơi|hồ|biển|phà|sông)\b/).test(ctx)) setting = 'water';
  else if (uni(/\b(exam|test|classroom|homework|teacher|school|university|bài kiểm tra|lớp học|trường)\b/).test(ctx)) setting = 'classroom';
  else if (uni(/\b(office|boss|email|meeting|company|developer|computer|laptop|work|working|văn phòng|công ty|sếp|làm việc)\b/).test(ctx)) setting = 'office';
  else if (uni(/\b(kitchen|cook|cooking|dinner|lunch|breakfast|eat|eating|hungry|soup|pasta|bread|coffee|tea|restaurant|cafe|bếp|ăn|đói|cà phê|nhà hàng)\b/).test(ctx)) setting = 'dining';
  else if (uni(/\b(sofa|couch|tv|television|living room|bed|sleep|sleeping|tired|room|hotel|ghế|tivi|phòng|giường|ngủ|mệt)\b/).test(ctx)) setting = 'living';
  else if (uni(/\b(hospital|doctor|nurse|sick|ill|toothache|headache|pain|medicine|bệnh viện|bác sĩ|y tá|ốm|đau)\b/).test(ctx)) setting = 'hospital';
  else if (uni(/\b(bus|train|station|airport|plane|street|road|car|drive|bike|shop|store|across the street|đường|phố|xe|tàu|ga|sân bay|cửa hàng)\b/).test(ctx)) setting = 'street';
  else if (uni(/\b(park|garden|tree|forest|mountain|flower|walk|run|running|công viên|vườn|cây|núi|chạy)\b/).test(ctx)) setting = 'park';

  return { subject, setting };
}

function renderSettingBackdrop(setting, ctx, hasProps) {
  let decor = `<rect x="8" y="124" width="224" height="34" rx="6" fill="#f8fafc"/><line x1="8" y1="124" x2="232" y2="124" stroke="#cbd5e1" stroke-width="1.4"/>`;
  if (setting === 'rain') {
    decor += `<path d="M24 22l-6 15M62 18l-6 15M104 24l-6 15M152 18l-6 15M198 24l-6 15M42 70l-6 15M176 74l-6 15" stroke="#64748b" stroke-width="1.5" stroke-opacity="0.55" stroke-linecap="round"/>`;
  } else if (setting === 'night') {
    decor += `<rect x="164" y="20" width="54" height="44" rx="6" fill="#1e293b" stroke="${INK}" stroke-width="1.6"/><circle cx="196" cy="38" r="8" fill="#fef08a"/><circle cx="176" cy="30" r="1.5" fill="#fff"/><circle cx="182" cy="50" r="1.3" fill="#fff"/>`;
  } else if (setting === 'water') {
    decor = `<rect x="8" y="114" width="224" height="44" rx="8" fill="#bae6fd" stroke="#0284c7" stroke-width="1.4"/><path d="M22 132q14-4 28 0t28 0M130 138q14-4 28 0t28 0" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`;
  } else if (setting === 'classroom') {
    decor += `<rect x="74" y="20" width="96" height="44" rx="4" fill="#f1f5f9" stroke="#64748b" stroke-width="1.4"/><line x1="90" y1="34" x2="154" y2="34" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/><line x1="90" y1="45" x2="138" y2="45" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/><circle cx="202" cy="34" r="12" fill="#ffffff" stroke="${INK}" stroke-width="1.3"/><path d="M202 34v-6M202 34l5 3" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>`;
  } else if (setting === 'office') {
    decor += `<rect x="158" y="22" width="56" height="42" rx="4" fill="#e0f2fe" stroke="#64748b" stroke-width="1.4"/><line x1="186" y1="22" x2="186" y2="64" stroke="#ffffff" stroke-width="1.6"/><line x1="158" y1="43" x2="214" y2="43" stroke="#ffffff" stroke-width="1.6"/>`;
  } else if (setting === 'dining') {
    decor += `<rect x="16" y="106" width="208" height="8" rx="3" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.2"/>`;
  } else if (setting === 'living') {
    decor += `<rect x="166" y="24" width="48" height="36" rx="4" fill="#fef9c3" stroke="#64748b" stroke-width="1.3"/><circle cx="190" cy="42" r="8" fill="#fb7185" fill-opacity="0.45"/>`;
  } else if (setting === 'street') {
    decor = `<rect x="8" y="126" width="224" height="32" rx="6" fill="#e2e8f0"/><line x1="8" y1="126" x2="232" y2="126" stroke="#64748b" stroke-width="1.5"/><path d="M20 142h26M66 142h26M112 142h26M158 142h26M202 142h20" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>`;
  } else if (setting === 'park') {
    decor += `<path d="M18 124q34-22 72 0t76 0 56 0" fill="#dcfce7" stroke="#86efac" stroke-width="1.2"/>`;
  } else if (uni(/\b(few|little|many|much|plenty|lot|more|most|less|than|ít|nhiều|hơn)\b/).test(ctx) && !hasProps) {
    decor += `<rect x="146" y="110" width="16" height="32" rx="3" fill="#c4b5fd" stroke="${INK}" stroke-width="1.3"/><rect x="168" y="92" width="16" height="50" rx="3" fill="#8b5cf6" stroke="${INK}" stroke-width="1.3"/><rect x="190" y="74" width="16" height="68" rx="3" fill="#6366f1" stroke="${INK}" stroke-width="1.3"/>`;
  }
  return decor;
}

export function renderExampleVisual(bookId, unit, example) {
  if (!example) return '';
  const rawEn = String(example.en || '');
  const cleanEn = rawEn.replace(/\*\*/g, '');
  const imgKey = `${bookId}:${unit?.unit_number}:${cleanEn.trim()}`;
  const customImg = EXAMPLE_IMAGES[imgKey];
  if (customImg) {
    return `
      <div class="example-scene-wrap" aria-hidden="true">
        <img class="example-scene-img" src="${escapeXml(customImg)}" alt="" loading="lazy" />
      </div>
    `;
  }
  return `
    <div class="example-scene-wrap" aria-hidden="true">
      ${buildSceneSvg(cleanEn, example.vi)}
    </div>
  `;
}

/**
 * The scene itself. `focus` (lower-case text, e.g. a vocabulary word and its meaning)
 * decides the first props and the mood; the sentence fills in setting, people and the rest.
 */
function buildSceneSvg(cleanEn, vi, { focus = '', sad = null, mood = null, cls = 'example-scene-svg', viewBox = '0 0 240 165', thumb = false } = {}) {
  const enLow = cleanEn.toLowerCase();
  const viLow = String(vi || '').toLowerCase();
  const ctx = focus ? `${enLow} ${viLow} ${focus}` : `${enLow} ${viLow}`;

  const h = hashStr(cleanEn + focus);
  const shirt = SHIRT_PALETTES[h % SHIRT_PALETTES.length];
  const shirt2 = SHIRT_PALETTES[(h + 2) % SHIRT_PALETTES.length];
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_COLORS[h % HAIR_COLORS.length];

  const { subject, setting } = analyzeSentenceContext(enLow, viLow);
  const isFemale = uni(/\b(she|her|sister|mother|mom|girl|woman|nurse|lan|mai|mary|anna|lisa|sarah|chị|cô ấy|mẹ)\b/).test(ctx);
  const isNeg = sad ?? uni(/\b(isn't|aren't|wasn't|weren't|don't|doesn't|didn't|never|no\s|not\s|không)\b/).test(ctx);
  const isQuestion = cleanEn.includes('?') || /\?\s/.test(focus);
  const pose = detectPose(ctx, isQuestion, isNeg);

  const props = detectAllProps(ctx, focus);
  const decor = renderSettingBackdrop(setting, ctx, props.length > 0);

  let chars = '';
  let propsSvg = '';
  // Square crop for small thumbnails: the prop named by the focus word, else the person.
  const square = (cx, cy, half) => `${cx - half} ${cy - half} ${half * 2} ${half * 2}`;
  const focusProp = Boolean(focus && props[0] && props[0].re.test(focus));
  let thumbBox = square(120, 100, 60);

  if (subject === 'animal' || subject === 'vehicle' || subject === 'place_thing' || subject === 'weather') {
    // Center the focal object/animal/weather when no human is in the sentence
    const centerSlots = [
      { x: 120, y: 98, s: 1.45 },
      { x: 184, y: 106, s: 1.0 },
      { x: 56, y: 106, s: 1.0 }
    ];
    propsSvg = props.map((p, idx) => {
      const sl = centerSlots[idx];
      return `<g transform="translate(${sl.x},${sl.y}) scale(${sl.s})"><ellipse cx="0" cy="22" rx="18" ry="3.5" fill="rgba(15,23,42,0.07)"/>${p.draw()}</g>`;
    }).join('');
    if (!props.length) {
      chars = drawPerson(120, 94, { shirt, skin, hair, female: isFemale, scale: 0.96, sad: isNeg, pose, mood });
      thumbBox = mood ? square(124, 98, 35) : square(120, 108, 44);
      if (mood) viewBox = '60 50 150 94';
    } else {
      thumbBox = square(120, 100, 42);
    }
  } else {
    const slots = [
      { x: 160, y: 108, s: 1.02 },
      { x: 205, y: 112, s: 0.85 },
      { x: 118, y: 116, s: 0.78 }
    ];
    propsSvg = props.map((p, idx) => {
      const sl = slots[idx];
      return `<g transform="translate(${sl.x},${sl.y}) scale(${sl.s})"><ellipse cx="0" cy="22" rx="18" ry="3.5" fill="rgba(15,23,42,0.07)"/>${p.draw()}</g>`;
    }).join('');

    const charX = props.length >= 3 ? 42 : (props.length === 0 ? 120 : 58);
    // A word with a mood shows one clear face instead of a group.
    chars = subject === 'plural' && !mood
      ? drawPerson(charX - 14, 98, { shirt, skin, hair, female: isFemale, scale: 0.86, sad: isNeg, pose }) +
        drawPerson(charX + 22, 102, { shirt: shirt2, skin: SKIN_TONES[(h + 1) % SKIN_TONES.length], hair: HAIR_COLORS[(h + 1) % HAIR_COLORS.length], female: !isFemale, scale: 0.82, sad: isNeg, pose })
      : drawPerson(charX, 94, { shirt, skin, hair, female: isFemale, scale: 0.96, sad: isNeg, pose, mood });
    thumbBox = focusProp ? square(160, 106, 34)
      : mood ? square(charX + 4, 98, 35)
      : subject === 'plural' ? square(charX + 4, 106, 50) : square(charX, 108, 44);
    if (mood && !focusProp) viewBox = `${charX - 60} 50 150 94`; // zoom on the face in the big view
  }

  return `<svg class="${cls}" viewBox="${thumb ? thumbBox : viewBox}" xmlns="http://www.w3.org/2000/svg">
        <rect width="240" height="165" rx="14" fill="#ffffff"/>
        ${decor}
        ${chars}
        ${propsSvg}
      </svg>`;
}

// Meanings that should get a sad face instead of a smile.
const NEGATIVE_VI = uni(/\b(buồn|giận|tức|khó chịu|bực|lo lắng|lo âu|sợ|chán|tệ|xấu|ghét|đau|mệt|ốm|bệnh|thô lỗ|bất lịch sự|khiếm nhã|cẩu thả|lười|kém|thất bại|thua|mất|nghèo|cô đơn|thất vọng|xấu hổ|ngượng|hối tiếc|tội|chết|nguy hiểm|tồi|khổ|căng thẳng|áp lực|ồn ào|bẩn|hỏng|lỗi|sai|vô ích|ngốc|dại dột|tham lam|ích kỷ|độc ác|keo kiệt|kiêu ngạo|hèn)\b/);

/**
 * Grammar-style scene for a vocabulary entry that has no emoji picture:
 * the example sentence that uses the word sets the scene, the word and its
 * Vietnamese meaning pick the main props and the mood. 0 bytes, 0 tokens.
 */
// Word meaning → facial expression (first match wins). Checked against "english word + vietnamese meaning".
const MOOD_RULES = [
  ['angry', uni(/\b(angry|furious|annoyed|irritated|rude|aggressive|giận|tức giận|tức tối|bực|bực bội|bực mình|cáu|nổi nóng|phẫn nộ|thô lỗ|hung hăng|gắt gỏng|khó chịu)\b/)],
  ['scared', uni(/\b(afraid|scared|frightened|terrified|nervous|worried|anxious|sợ|sợ hãi|hoảng|hoảng sợ|lo lắng|lo âu|lo sợ|căng thẳng|bồn chồn|run sợ|e ngại|rụt rè|nhút nhát)\b/)],
  ['surprised', uni(/\b(surprised|amazed|astonished|shocked|stunned|ngạc nhiên|bất ngờ|sửng sốt|kinh ngạc|choáng|choáng váng|sốc|không thể tin)\b/)],
  ['tired', uni(/\b(tired|exhausted|sleepy|bored|lazy|mệt|mệt mỏi|buồn ngủ|kiệt sức|chán|chán nản|nhàm chán|uể oải|lười|lười biếng|(?<!phòng |giường |túi )ngủ)\b/)],
  ['thinking', uni(/\b(think|opinion|believe|wonder|guess|suppose|remember|forget|understand|confused|consider|decide|imagine|nghĩ|suy nghĩ|ý kiến|quan điểm|cho rằng|tin rằng|tự hỏi|đoán|nhớ|quên|hiểu|bối rối|phân vân|cân nhắc|quyết định|tưởng tượng|thắc mắc)\b/)],
  ['sad', NEGATIVE_VI],
  ['happy', uni(/\b(happy|glad|pleased|delighted|excited|cheerful|kind|friendly|proud|love|enjoy|fun|vui|vui vẻ|hạnh phúc|vui mừng|hào hứng|phấn khích|hài lòng|thân thiện|tốt bụng|tử tế|tự hào|yêu(?! cầu)|thích(?! hợp| nghi| ứng)|thú vị|hân hoan|lạc quan|biết ơn|cảm ơn|chúc mừng|tuyệt vời)\b/)]
];

/** Mood for a word, or null when its meaning has no clear feeling. */
export function wordMood(w) {
  const text = `${String(w?.word || '').toLowerCase()} ${String(w?.nghia_tieng_viet || '').toLowerCase()}`;
  for (const [mood, re] of MOOD_RULES) if (re.test(text)) return mood;
  return null;
}

/**
 * Only words whose picture says something about their meaning get one:
 * an object named by the word/meaning, or a facial expression from the meaning.
 * Everything else returns '' (a generic smiling person teaches nothing).
 */
export function renderWordScene(w, { thumb = false } = {}) {
  if (!w) return '';
  const ex = (w.vi_du || [])[0] || { en: w.word, vi: '' };
  const gloss = String(w.nghia_tieng_viet || '').toLowerCase();
  const focus = `${String(w.word || '').toLowerCase()} ${gloss}`;
  const mood = wordMood(w);
  if (!mood && !PROP_CATALOG.some((p) => p.re.test(focus))) return '';
  return buildSceneSvg(String(ex.en || '').replace(/\*\*/g, ''), ex.vi, {
    focus,
    mood,
    sad: mood === 'sad' || mood === 'angry' || mood === 'scared' ? true : mood ? false : null,
    cls: 'word-scene-svg',
    viewBox: '8 22 224 140', // trim the empty margins so the people/props read larger
    thumb
  });
}

