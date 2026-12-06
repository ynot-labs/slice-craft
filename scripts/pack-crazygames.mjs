import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist-crazygames');
const RELEASE_DIR = path.join(ROOT, 'release');
const ZIP_PATH = path.join(RELEASE_DIR, 'slice-craft-crazygames.zip');

function run(cmd, args, cwd = ROOT) {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function collectFiles(dir, prefix = '') {
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      list.push(...collectFiles(full, rel));
    } else {
      list.push({ rel, full, size: fs.statSync(full).size });
    }
  }
  return list;
}

console.log('1/4 Type-checking and building CrazyGames release bundle...');
fs.rmSync(OUT_DIR, { recursive: true, force: true });
run('npx', ['tsc', '--noEmit']);
run('npx', ['vite', 'build', '--mode', 'crazygames']);

console.log('2/4 Verifying CrazyGames QA checklist...');
const indexPath = path.join(OUT_DIR, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error('Missing index.html at build root!');
}
const html = fs.readFileSync(indexPath, 'utf-8');
if (!html.includes('<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>')) {
  throw new Error('CrazyGames SDK v3 script must be loaded synchronously in <head> without async!');
}
if (/["']\/assets\//.test(html) || /["']\/favicon/.test(html)) {
  throw new Error('Absolute asset path detected in dist-crazygames/index.html (must be relative ./)!');
}

const files = collectFiles(OUT_DIR);
for (const f of files) {
  if (f.rel.endsWith('.map')) {
    throw new Error(`Unexpected source map in CrazyGames build: ${f.rel}`);
  }
  if (f.rel.endsWith('.js')) {
    const code = fs.readFileSync(f.full, 'utf-8');
    if (code.includes('Simulated Store Purchase')) {
      throw new Error(`Sandbox IAP checkout string leaked into CrazyGames bundle: ${f.rel}`);
    }
  }
}

console.log('3/4 Creating CrazyGames upload zip (index.html at archive root)...');
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.rmSync(ZIP_PATH, { force: true });
run('zip', ['-r', '-9', ZIP_PATH, '.'], OUT_DIR);

const zipStat = fs.statSync(ZIP_PATH);
const totalRaw = files.reduce((s, f) => s + f.size, 0);

console.log('4/4 CrazyGames package ready!');
console.log(`   Output ZIP : ${ZIP_PATH}`);
console.log(`   ZIP Size   : ${(zipStat.size / 1024).toFixed(1)} KB (Raw: ${(totalRaw / 1024).toFixed(1)} KB)`);
console.log('   Contents   :');
for (const f of files) {
  console.log(`     - ${f.rel} (${(f.size / 1024).toFixed(1)} KB)`);
}
