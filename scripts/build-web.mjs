import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Entry HTML for Capacitor WebView
fs.copyFileSync(path.join(root, 'index.html'), path.join(outDir, 'index.html'));

// Copy only runtime web assets (skip source PDFs and raw per-book JSONs)
copyRecursive(path.join(root, 'src', 'js'), path.join(outDir, 'src', 'js'));
copyRecursive(path.join(root, 'src', 'styles'), path.join(outDir, 'src', 'styles'));
copyRecursive(path.join(root, 'src', 'assets', 'examples'), path.join(outDir, 'src', 'assets', 'examples'));
if (fs.existsSync(path.join(root, 'src', 'assets', 'vocab-icons'))) copyRecursive(path.join(root, 'src', 'assets', 'vocab-icons'), path.join(outDir, 'src', 'assets', 'vocab-icons'));

const runtimeDataFiles = ['grammar-db.json', 'vocab-db.json', 'example-images.json', 'vocab-images.json', 'vocab-svg.json', 'vocab-icons.json'];
for (const file of runtimeDataFiles) {
  const srcFile = path.join(root, 'src', 'data', file);
  if (fs.existsSync(srcFile)) {
    copyRecursive(srcFile, path.join(outDir, 'src', 'data', file));
  }
}

console.log('Built www/ for Capacitor successfully.');
