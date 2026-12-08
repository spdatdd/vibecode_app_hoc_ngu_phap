// Highlight the vocabulary word inside its example sentences, the same way grammar
// examples highlight their structure (<mark class="grammar-focus">).
// - `**text**` markers in the data win (manual override, same as grammar).
// - Otherwise the word is matched automatically, including inflected forms
//   (crash -> crashed, fall out with -> fell out with, child -> children),
//   placeholders (bring somebody something -> bring me a glass...) and affixes (-tion).

const escapeHtml = str => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const IRREGULAR = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'], do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone'], get: ['got', 'gotten', 'getting'], make: ['made'],
  take: ['took', 'taken'], bring: ['brought'], come: ['came'], give: ['gave', 'given'],
  see: ['saw', 'seen'], fall: ['fell', 'fallen'], find: ['found'], think: ['thought'],
  buy: ['bought'], catch: ['caught'], teach: ['taught'], fight: ['fought'], seek: ['sought'],
  keep: ['kept'], sleep: ['slept'], feel: ['felt'], leave: ['left'], meet: ['met'],
  lose: ['lost'], send: ['sent'], spend: ['spent'], build: ['built'], lend: ['lent'],
  pay: ['paid'], say: ['said'], lay: ['laid'], tell: ['told'], sell: ['sold'],
  hold: ['held'], stand: ['stood'], understand: ['understood'], run: ['ran'],
  begin: ['began', 'begun'], drink: ['drank', 'drunk'], sing: ['sang', 'sung'],
  swim: ['swam', 'swum'], ring: ['rang', 'rung'], sink: ['sank', 'sunk'],
  write: ['wrote', 'written'], ride: ['rode', 'ridden'], drive: ['drove', 'driven'],
  rise: ['rose', 'risen'], speak: ['spoke', 'spoken'], break: ['broke', 'broken'],
  choose: ['chose', 'chosen'], wake: ['woke', 'woken'], steal: ['stole', 'stolen'],
  freeze: ['froze', 'frozen'], forget: ['forgot', 'forgotten'], eat: ['ate', 'eaten'],
  know: ['knew', 'known'], grow: ['grew', 'grown'], throw: ['threw', 'thrown'],
  blow: ['blew', 'blown'], fly: ['flew', 'flown', 'flies'], draw: ['drew', 'drawn'],
  show: ['showed', 'shown'], wear: ['wore', 'worn'], tear: ['tore', 'torn'],
  bear: ['bore', 'born', 'borne'], swear: ['swore', 'sworn'], hide: ['hid', 'hidden'],
  bite: ['bit', 'bitten'], shake: ['shook', 'shaken'], forgive: ['forgave', 'forgiven'],
  lie: ['lay', 'lain', 'lying', 'lied'], hang: ['hung'], dig: ['dug'], stick: ['stuck'],
  strike: ['struck'], win: ['won'], light: ['lit'], read: ['read'], lead: ['led'],
  feed: ['fed'], bleed: ['bled'], flee: ['fled'], shoot: ['shot'], sit: ['sat'],
  hear: ['heard'], mean: ['meant'], deal: ['dealt'], dream: ['dreamt'], learn: ['learnt'],
  burn: ['burnt'], spell: ['spelt'], smell: ['smelt'], spill: ['spilt'], leap: ['leapt'],
  bend: ['bent'], weep: ['wept'], sweep: ['swept'], creep: ['crept'], kneel: ['knelt'],
  arise: ['arose', 'arisen'], forbid: ['forbade', 'forbidden'], slide: ['slid'],
  overcome: ['overcame'], become: ['became'], undergo: ['underwent', 'undergone'],
  withdraw: ['withdrew', 'withdrawn'], undertake: ['undertook', 'undertaken'],
  // irregular plurals
  child: ['children'], man: ['men'], woman: ['women'], person: ['people'],
  foot: ['feet'], tooth: ['teeth'], mouse: ['mice'], goose: ['geese'],
  life: ['lives'], wife: ['wives'], knife: ['knives'], leaf: ['leaves'], half: ['halves'],
  shelf: ['shelves'], wolf: ['wolves'], thief: ['thieves'], crisis: ['crises'],
  analysis: ['analyses'], phenomenon: ['phenomena'], criterion: ['criteria']
};

// Short function words: matched literally, never inflected.
const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'up', 'out', 'off', 'with', 'for', 'by',
  'and', 'or', 'it', 'as', 'into', 'onto', 'from', 'over', 'down', 'away', 'about',
  'around', 'through', 'after', 'across', 'along', 'than', 'so', 'not', 'no', 'all'
]);
const POSSESSIVES = new Set(["one's", "someone's", "somebody's", "sb's", 'your']);
const OBJECT_PLACEHOLDERS = new Set(['someone', 'somebody', 'something', 'sb', 'sth', 'one', 'oneself', 'yourself', 'doing']);
const POSSESSIVE_RX = "(?:my|your|his|her|its|our|their|[A-Za-z]+'s)";
const REFLEXIVE_RX = '(?:myself|yourself|himself|herself|itself|ourselves|yourselves|themselves|oneself)';
const OBJECT_RX = "[A-Za-z'-]+(?:\\s+[A-Za-z'-]+){0,3}?";

function wordForms(token) {
  const w = token.toLowerCase();
  if (FUNCTION_WORDS.has(w) || !/^[a-z-]+$/.test(w)) return [w];
  const irregular = irregularForms(w);
  if (w.length < 3) return [w, `${w}s`, `${w}es`, `${w}ing`, ...irregular];
  const forms = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`, `${w}er`, `${w}est`, `${w}ly`]);
  if (w.endsWith('e')) { const b = w.slice(0, -1); forms.add(`${b}ing`); forms.add(`${w}r`); forms.add(`${w}st`); }
  if (w.endsWith('ie')) forms.add(`${w.slice(0, -2)}ying`);
  if (/[^aeiou]y$/.test(w)) { const b = w.slice(0, -1); ['ies', 'ied', 'ier', 'iest', 'ily'].forEach(s => forms.add(b + s)); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) { const d = w + w.slice(-1); ['ed', 'ing', 'er', 'est'].forEach(s => forms.add(d + s)); }
  if (/(?:f|fe)$/.test(w)) forms.add(w.replace(/(?:f|fe)$/, 'ves'));
  irregular.forEach(f => forms.add(f));
  // plural headword -> singular in the sentence ("trends" -> "trend")
  if (w.length > 4 && w.endsWith('ies')) forms.add(w.slice(0, -3) + 'y');
  else if (w.length > 4 && /(?:ch|sh|ss|x)es$/.test(w)) forms.add(w.slice(0, -2));
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) forms.add(w.slice(0, -1));
  return [...forms];
}

// Irregular forms, also for compounds ("oversleep" -> "overslept", "outdo" -> "outdone").
function irregularForms(w) {
  if (IRREGULAR[w]) return IRREGULAR[w];
  for (const [k, list] of Object.entries(IRREGULAR)) {
    if (w.length >= k.length + 2 && w.endsWith(k)) {
      const pre = w.slice(0, -k.length);
      return list.map(f => pre + f);
    }
  }
  return [];
}

const PARTICLES = new Set(['for', 'back', 'down', 'up', 'out', 'off', 'across', 'away', 'on', 'in', 'over', 'around', 'aside', 'through']);
const GAP_RX = "(?:\\s+[A-Za-z'-]+){0,3}?";
const NOUN_HEADS = new Set(['child', 'man', 'woman', 'person', 'foot', 'tooth', 'mouse', 'goose', 'life', 'wife', 'knife', 'leaf', 'half', 'shelf', 'wolf', 'thief']);
// Verbs that may be separated from the rest of the phrase ("put the vase back", "got completely wet").
const isVerbHead = t => Boolean(IRREGULAR[t.toLowerCase()]) && !NOUN_HEADS.has(t.toLowerCase());

function tokenPattern(token) {
  const t = token.toLowerCase();
  if (POSSESSIVES.has(t)) return POSSESSIVE_RX;
  if (t === 'oneself' || t === 'yourself') return REFLEXIVE_RX;
  if (OBJECT_PLACEHOLDERS.has(t)) return OBJECT_RX;
  return `(?:${wordForms(token).sort((a, b) => b.length - a.length).map(escapeRegex).join('|')})`;
}

// Clean a headword into one or more phrases to look for.
function headwordVariants(word) {
  const raw = String(word || '');
  // keep dots of abbreviations like "e.g." / "i.e.", drop other punctuation
  // "from ... to" -> gap in the middle; "It's..." / "How about...?" -> trailing gap is dropped later
  const clean = s => s
    .replace(/\s*(?:\.{2,}|…)\s*/g, ' something ')
    .replace(/[“”"!?]/g, ' ')
    .replace(/\bto do (?:something|sth)\b/gi, 'to')
    .replace(/^(?:can[’']t|don[’']t|cannot|not)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const pieces = [raw.replace(/\([^)]*\)/g, ' ')];
  // "personal computer (PC)" -> also "PC"; "(micro) chip" -> also "micro chip", "microchip"
  const inParens = [...raw.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
  if (inParens.length) {
    pieces.push(raw.replace(/[()]/g, ''), raw.replace(/\(([^)]*)\)\s*/g, '$1'), ...inParens);
  }
  const out = pieces
    .map(clean)
    .flatMap(s => s.split(/\s*\/\s*|\s*,\s*/))
    .map(s => s.trim().replace(/^be\s+(?=\S)/i, '')) // "be set in" -> "set in"
    .filter(Boolean);
  return [...new Set(out)];
}

const B = '(?<![A-Za-z])';
const E = '(?![A-Za-z])';

/** Build the list of regexes to try, most specific first. */
export function buildVocabRegexes(word) {
  const out = [];
  for (const v of headwordVariants(word)) {
    // Affixes: "-tion" (suffix) or "un-" (prefix)
    const suffix = v.match(/^-([A-Za-z]+)$/);
    const prefix = v.match(/^([A-Za-z]+)-$/);
    if (suffix) { out.push(new RegExp(`${B}[A-Za-z]+${escapeRegex(suffix[1])}${E}`, 'gi')); continue; }
    if (prefix) { out.push(new RegExp(`${B}${escapeRegex(prefix[1])}(?:-?[A-Za-z]+|-)?${E}`, 'gi')); continue; }
    const isHolder = t => OBJECT_PLACEHOLDERS.has(t.toLowerCase()) || POSSESSIVES.has(t.toLowerCase());
    const tokens = v.split(/\s+/).filter(Boolean);
    // Leading/trailing placeholders are not highlighted ("look after someone" -> "look after").
    while (tokens.length > 1 && isHolder(tokens[tokens.length - 1])) tokens.pop();
    while (tokens.length > 1 && isHolder(tokens[0])) tokens.shift();
    if (!tokens.length || tokens.every(isHolder)) continue;
    // Fixed words are captured (and highlighted); placeholders/gaps match but stay plain,
    // e.g. "**asked** my brother **to**", "**put** the vase **back**".
    const segs = tokens.map(t => ({ fixed: !isHolder(t), src: tokenPattern(t) }));
    out.push(segmentsRegex(segs));
    // Separable form: verb ... rest ("put the vase back", "got completely wet")
    if (tokens.length >= 2 && !isHolder(tokens[1]) && (isVerbHead(tokens[0]) || PARTICLES.has(tokens[1].toLowerCase()))) {
      out.push(segmentsRegex([segs[0], { fixed: false, gap: true, src: GAP_RX }, ...segs.slice(1)]));
    }
  }
  return out;
}

// Join segments with whitespace; consecutive fixed segments share one capture group.
function segmentsRegex(segs) {
  let src = B;
  let open = false;
  segs.forEach((s, i) => {
    if (s.gap) { if (open) { src += ')'; open = false; } src += s.src; return; }
    const sep = i === 0 ? '' : '\\s+';
    if (s.fixed) {
      if (!open) { src += `${sep}(`; open = true; } else src += sep;
      src += s.src;
    } else {
      if (open) { src += ')'; open = false; }
      src += `${sep}${s.src}`;
    }
  });
  if (open) src += ')';
  return new RegExp(src + E, 'gid');
}

/** Fallback for phrases: content words of the headword (e.g. "shopping" in "do the shopping"). */
function contentWordRegex(word) {
  const tokens = headwordVariants(word)
    .flatMap(v => v.split(/\s+/))
    .filter(t => t.length >= 4 && !FUNCTION_WORDS.has(t.toLowerCase())
      && !OBJECT_PLACEHOLDERS.has(t.toLowerCase()) && !POSSESSIVES.has(t.toLowerCase()));
  if (!tokens.length) return null;
  return new RegExp(`${B}(?:${tokens.map(tokenPattern).join('|')})${E}`, 'gi');
}

/** Return [start, end] ranges of the word in a sentence (empty if not found). */
export function findVocabRanges(sentence, word) {
  const text = String(sentence ?? '');
  const collect = rx => {
    const ranges = [];
    rx.lastIndex = 0;
    let m;
    while ((m = rx.exec(text))) {
      if (!m[0]) { rx.lastIndex++; continue; }
      const groups = (m.indices || []).slice(1).filter(Boolean);
      if (groups.length) groups.forEach(([s, e]) => { if (e > s) ranges.push([s, e]); });
      else ranges.push([m.index, m.index + m[0].length]);
    }
    return ranges;
  };
  for (const rx of buildVocabRegexes(word)) {
    const r = collect(rx);
    if (r.length) return r;
  }
  if (/\s/.test(String(word || '').trim())) {
    const rx = contentWordRegex(word);
    if (rx) return collect(rx);
  }
  return [];
}

/** Escaped HTML of an example sentence with the vocabulary word wrapped in <mark>. */
export function formatVocabExample(sentence, word) {
  const raw = String(sentence ?? '');
  if (/\*\*[^*]+\*\*/.test(raw)) {
    return escapeHtml(raw).replace(/\*\*([^*]+)\*\*/g, '<mark class="grammar-focus">$1</mark>');
  }
  const ranges = findVocabRanges(raw, word);
  if (!ranges.length) return escapeHtml(raw);
  let html = '';
  let pos = 0;
  for (const [s, e] of ranges) {
    if (s < pos) continue;
    html += escapeHtml(raw.slice(pos, s)) + `<mark class="grammar-focus">${escapeHtml(raw.slice(s, e))}</mark>`;
    pos = e;
  }
  return html + escapeHtml(raw.slice(pos));
}
