// Rule-based pictures for word groups the embedding model handles badly:
// days, months, countries (flags), nationalities and languages, a few numbers.
// Flags render as two letters on Windows but as real flags on Android/iOS/macOS.

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december'];
const NUMBERS = { zero: '0️⃣', hundred: '💯', thousand: '🔢', million: '🔢', billion: '🔢' };

const COUNTRY_ALIAS = {
  us: 'united states', usa: 'united states', 'us(a)': 'united states', america: 'united states',
  uk: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom',
  scotland: 'united kingdom', wales: 'united kingdom', eu: 'european union', europe: 'european union',
  uae: 'united arab emirates', holland: 'netherlands'
};
// nationality / language adjective → country name in the emoji data
const DEMONYM = {
  american: 'united states', british: 'united kingdom', english: 'united kingdom', scottish: 'united kingdom',
  welsh: 'united kingdom', irish: 'ireland', french: 'france', german: 'germany', italian: 'italy',
  spanish: 'spain', portuguese: 'portugal', dutch: 'netherlands', danish: 'denmark', swedish: 'sweden',
  norwegian: 'norway', finnish: 'finland', icelandic: 'iceland', polish: 'poland', russian: 'russia',
  greek: 'greece', turkish: 'türkiye', hungarian: 'hungary', czech: 'czechia', swiss: 'switzerland',
  austrian: 'austria', belgian: 'belgium', latvian: 'latvia', maltese: 'malta', cypriot: 'cyprus',
  chinese: 'china', mandarin: 'china', cantonese: 'hong kong sar china', japanese: 'japan',
  korean: 'south korea', vietnamese: 'vietnam', thai: 'thailand', indian: 'india', pakistani: 'pakistan',
  bangladeshi: 'bangladesh', indonesian: 'indonesia', malaysian: 'malaysia', filipino: 'philippines',
  taiwanese: 'taiwan', australian: 'australia', canadian: 'canada', mexican: 'mexico',
  brazilian: 'brazil', argentinian: 'argentina', argentine: 'argentina', chilean: 'chile',
  colombian: 'colombia', peruvian: 'peru', egyptian: 'egypt', moroccan: 'morocco', tunisian: 'tunisia',
  nigerian: 'nigeria', kenyan: 'kenya', 'south african': 'south africa', saudi: 'saudi arabia',
  'saudi arabian': 'saudi arabia', iraqi: 'iraq', iranian: 'iran', kuwaiti: 'kuwait', yemeni: 'yemen',
  israeli: 'israel', hebrew: 'israel', 'new zealander': 'new zealand', european: 'european union'
};

export function buildFlags(rawEmoji) {
  const flags = new Map();
  for (const e of rawEmoji) {
    if (e.group !== 9 || !/^flag: /.test(e.label)) continue;
    if (/\u{E0067}/u.test(e.emoji)) continue; // England/Scotland/Wales tag sequences: poor support
    flags.set(e.label.slice(6).toLowerCase().replace(/[’']/g, "'"), e.emoji);
  }
  return flags;
}

/** Returns { value, why } or null. vi = Vietnamese gloss. */
export function ruleFor(word, vi, flags) {
  const w = word.toLowerCase().trim().replace(/^the /, '').replace(/[.!]+$/, '');
  if (DAYS.includes(w)) return { value: '📅', why: 'thứ' };
  if (MONTHS.includes(w) && (w !== 'may' || /tháng/i.test(vi))) return { value: '🗓️', why: 'tháng' };
  if (NUMBERS[w]) return { value: NUMBERS[w], why: 'số' };
  const country = COUNTRY_ALIAS[w] || w;
  if (/^[A-Z]/.test(word.replace(/^the /, '')) && flags.has(country)) return { value: flags.get(country), why: 'nước' };
  const demo = /^[A-Z]/.test(word) && DEMONYM[w]; // "polish" (verb) is not "Polish"
  if (demo && flags.has(demo)) {
    const lang = /^tiếng/i.test(vi.trim());
    return { value: lang ? `${flags.get(demo)} 🗣️` : flags.get(demo), why: lang ? 'ngôn ngữ' : 'quốc tịch' };
  }
  return null;
}
