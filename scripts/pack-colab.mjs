import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const stageDir = path.join(root, '.colab-stage');
const zipPath = path.join(root, 'english-learning-colab.zip');

const SKIP_DIRS = new Set(['node_modules', 'www', '.git', '.colab-stage', 'build', '.gradle']);

function copyFiltered(src, dest, rel = '') {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  const normRel = rel.replace(/\\/g, '/');

  if (normRel === 'src/assets/Cambridge') return; // skip heavy source PDFs
  if (normRel === 'english-learning-colab.zip') return;

  if (stat.isDirectory()) {
    const base = path.basename(src);
    if (SKIP_DIRS.has(base)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyFiltered(
        path.join(src, entry),
        path.join(dest, entry),
        normRel ? `${normRel}/${entry}` : entry
      );
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.rmSync(zipPath, { force: true });

copyFiltered(root, stageDir);

// Use Windows built-in bsdtar (-a auto-detects .zip) so paths use forward slashes for Linux/Colab unzip
execFileSync('tar', ['-a', '-c', '-f', zipPath, '-C', stageDir, '.'], { stdio: 'inherit' });
fs.rmSync(stageDir, { recursive: true, force: true });

const sizeMb = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`Created ${path.basename(zipPath)} (${sizeMb} MB)`);
