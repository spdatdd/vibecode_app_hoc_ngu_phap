// Whitelist SVG sanitiser shared by the vocabulary icon scripts.
// Rebuilds the markup from allowed elements/attributes only.
const ELEMENTS = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const DROP_WITH_CONTENT = new Set(['title', 'desc', 'metadata']);
const FORBIDDEN = new Set(['script', 'foreignobject', 'image', 'use', 'style', 'iframe', 'a', 'animate', 'set', 'animatetransform', 'animatemotion', 'text', 'tspan', 'defs', 'lineargradient', 'radialgradient', 'filter', 'mask', 'clippath', 'pattern', 'symbol']);
const ATTRS = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points',
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity',
  'stroke-opacity', 'fill-rule', 'transform']);
const SAFE_VALUE = /^[#a-zA-Z0-9\s.,+\-()%]*$/;
// Compact path data ("l-.03.03", "1.78.29") separates numbers only by "-" or ".", so a
// rounded number gets a leading space whenever it would otherwise merge with the previous one.
const rounder = (dp) => (v) => v.replace(/-?\d*\.\d+(?:e-?\d+)?/gi, (n, at, all) => {
  const r = String(Math.round(Number(n) * 10 ** dp) / 10 ** dp);
  return at > 0 && /[\d.]/.test(all[at - 1]) && r[0] !== '-' ? ' ' + r : r;
});

/**
 * Returns { inner, viewBox } with clean markup rebuilt from whitelisted parts, or { error }.
 * opts: maxShapes (120), maxChars (8000), decimals (1).
 */
export function sanitizeSvg(src, { maxShapes = 120, maxChars = 8000, decimals = 1, minShapes = 2 } = {}) {
  const round = rounder(decimals);
  const m = String(src).match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
  if (!m) return { error: 'no <svg>' };
  const vb = (m[1].match(/viewBox\s*=\s*["']([\d.\s,-]+)["']/i) || [])[1];
  const viewBox = vb ? vb.trim().split(/[\s,]+/).map((n) => Math.round(Number(n) * 10) / 10).join(' ') : '0 0 100 100';
  const body = m[2].replace(/<!--[\s\S]*?-->/g, '');
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)([^>]*?)(\/?)\s*>/g;
  let out = '';
  let depth = 0;
  let skip = 0;
  let count = 0;
  let t;
  while ((t = tagRe.exec(body))) {
    const [, closing, rawName, attrText, selfClose] = t;
    const name = rawName.toLowerCase();
    if (FORBIDDEN.has(name)) return { error: `<${name}> not allowed` };
    if (DROP_WITH_CONTENT.has(name)) { if (!selfClose) skip += closing ? -1 : 1; continue; }
    if (skip > 0) continue;
    if (!ELEMENTS.has(name)) continue; // unknown harmless tag: ignore
    if (closing) {
      if (name === 'g' && depth > 0) { out += '</g>'; depth--; }
      continue;
    }
    const attrMap = new Map(); // a repeated attribute is invalid XML: the last one wins
    const aRe = /([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let a;
    while ((a = aRe.exec(attrText))) {
      const an = a[1].toLowerCase();
      const av = (a[2] ?? a[3] ?? '').trim();
      if (/url\s*\(|javascript|expression/i.test(av)) return { error: 'url()/script in attribute' };
      if (!ATTRS.has(an) || !SAFE_VALUE.test(av)) continue;
      attrMap.delete(an);
      attrMap.set(an, round(av));
    }
    const attrs = [...attrMap].map(([an, av]) => `${an}="${av}"`);
    if (++count > maxShapes) return { error: 'too many shapes' };
    const open = `<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
    if (name === 'g' && !selfClose) { out += `${open}>`; depth++; } else out += `${open}/>`;
  }
  out += '</g>'.repeat(depth);
  if (count < minShapes) return { error: 'empty icon' };
  if (out.length > maxChars) return { error: `too long (${out.length} chars)` };
  return { inner: out, viewBox };
}

