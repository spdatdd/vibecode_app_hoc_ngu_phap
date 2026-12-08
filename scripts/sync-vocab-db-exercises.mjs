// Copy `bai_tap` from src/data/vocabulary_*_content.json into src/data/vocab-db.json
// (the file the app loads at runtime). Run after generate-vocab-exercises.mjs.
// Usage: node scripts/sync-vocab-db-exercises.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const BOOK_FILES = {
  'Vocabulary 1': 'vocabulary_1',
  'Vocabulary 2.1': 'vocabulary_2_1',
  'Vocabulary 2.2': 'vocabulary_2_2',
  'Vocabulary 3': 'vocabulary_3'
};

const dbPath = path.join(DATA_DIR, 'vocab-db.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
const content = {};
let synced = 0, missing = 0;

for (const u of db) {
  const file = BOOK_FILES[u.book];
  if (!file) { missing++; continue; }
  content[file] ||= JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${file}_content.json`), 'utf8'));
  const src = content[file].find(x => x.unit_number === u.unit_number && x.title === u.title);
  if (src && Array.isArray(src.bai_tap) && src.bai_tap.length) {
    u.bai_tap = src.bai_tap;
    synced++;
  } else {
    missing++;
    console.warn(`No bai_tap for ${u.book} unit ${u.unit_number} "${u.title}"`);
  }
}

fs.writeFileSync(dbPath, JSON.stringify(db), 'utf8');
console.log(`vocab-db.json: ${synced} units synced, ${missing} without exercises`);
