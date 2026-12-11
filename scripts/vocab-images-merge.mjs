// Shared by vocab-images-build.mjs and vocab-images-review.mjs.
// Builds src/data/vocab-images.json from the reviewed (manual) map plus the auto picks.
//   manual[word] = "🎩"     always used
//   manual[word] = ""       reviewed: show no image
import { readFile, writeFile } from 'node:fs/promises';

export const MANUAL_PATH = 'scripts/data/vocab-images-manual.json';
export const REVIEW_PATH = 'work/vocab-images-review.json';
export const OUTPUT_PATH = 'src/data/vocab-images.json';

const lines = (obj) => JSON.stringify(obj, null, 0).replace(/","/g, '",\n"') + '\n';

export async function readManual(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return {}; }
}
export const writeManual = (path, manual) => writeFile(path, lines(manual));

/** words: all vocabulary words in app order; auto: { word: value } (kept auto picks). */
export function mergeImages(words, manual, auto) {
  const manualLc = new Map(Object.entries(manual).map(([k, v]) => [k.toLowerCase(), v]));
  const out = {};
  for (const word of words) {
    const lc = word.toLowerCase();
    const v = manualLc.has(lc) ? manualLc.get(lc) : auto[word];
    if (v) out[word] = v;
  }
  return out;
}
export const writeImages = (path, map) => writeFile(path, lines(map));
