import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data');
const ICONS = path.join(ROOT, 'icons');
const MANIFESTS = path.join(ROOT, 'manifests');
const DIST = path.join(ROOT, 'dist');
const EXTENSION_FILES = path.join(ROOT, 'extension files');

const SHARED = [
  'src/shared/constants.js',
  'src/shared/domain.js',
  'src/shared/storage.js',
  'src/shared/messages.js',
  'src/shared/i18n-text.js',
  'src/shared/scoring.js',
  'src/shared/review.js',
  'src/shared/signals.js',
  'src/shared/analyze.js',
];
const POPUP_SHARED = SHARED.slice(0, 7); // constants, domain, storage, messages, i18n-text, scoring, review

function resolve(p) { return String(p).startsWith('/') ? p : path.join(ROOT, p); }
function read(p) { return fs.readFileSync(resolve(p), 'utf8'); }
function write(p, content) { fs.mkdirSync(path.dirname(resolve(p)), { recursive: true }); fs.writeFileSync(resolve(p), content, 'utf8'); }

function concat(files, out) {
  const existing = files.filter((f) => fs.existsSync(path.join(ROOT, f)));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (existing.length === 0) { write(out, ''); return; }
  let body = '';
  for (const f of existing) body += read(f) + '\n';
  write(out, body);
}

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dst)) fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function rmdir(p) {
  if (!fs.existsSync(p)) return;
  for (const ent of fs.readdirSync(p)) {
    const c = path.join(p, ent);
    if (fs.statSync(c).isDirectory()) rmdir(c);
    else fs.unlinkSync(c);
  }
  fs.rmdirSync(p);
}

const REQUIRED_FILES = [
  'manifest.json',
  'background/service-worker.js',
  'content/content-script.js',
  'popup/popup.html',
  'icons/icon-128.png',
  'data/blocklist.json',
];

function verifyPackage(target, distRoot, zipPath) {
  for (const rel of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(distRoot, rel))) throw new Error(`${target} build is missing ${rel}`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(distRoot, 'manifest.json'), 'utf8'));
  if (target === 'chromium') {
    if (!manifest.background?.service_worker) throw new Error('Chromium manifest is missing background.service_worker');
  } else if (target === 'firefox') {
    if (!manifest.background?.scripts?.length) throw new Error('Firefox manifest is missing background.scripts');
    if (!manifest.browser_specific_settings?.gecko?.id) throw new Error('Firefox manifest is missing browser_specific_settings.gecko.id');
  }
  const entries = execSync(`unzip -Z1 "${zipPath}"`, { encoding: 'utf8' })
    .split('\n').map((e) => e.replace(/^\.\//, '')).filter(Boolean);
  if (!entries.includes('manifest.json')) throw new Error(`${zipPath} must contain manifest.json at the zip root`);
  for (const rel of REQUIRED_FILES) {
    if (!entries.includes(rel)) throw new Error(`${zipPath} is missing ${rel}`);
  }
}

function zipDir(dir, zipPath) {
  execSync(`zip -r -X -9 "${zipPath}" .`, { cwd: dir, stdio: 'pipe' });
}

(async () => {
  const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox'];
  rmdir(DIST);
  fs.mkdirSync(DIST, { recursive: true });
  fs.mkdirSync(EXTENSION_FILES, { recursive: true });
  for (const t of targets) {
    const distRoot = path.join(DIST, t);
    copyDir(SRC, distRoot);
    copyDir(DATA, path.join(distRoot, 'data'));
    copyDir(ICONS, path.join(distRoot, 'icons'));

    concat([...SHARED, 'src/background/background.js', 'src/background/service-worker.js'], path.join(distRoot, 'background/service-worker.js'));
    concat([...SHARED, 'src/content/content-script.js'], path.join(distRoot, 'content/content-script.js'));
    concat([...POPUP_SHARED, 'src/popup/popup.js'], path.join(distRoot, 'popup/popup.js'));
    concat([...POPUP_SHARED, 'src/warning/warning.js'], path.join(distRoot, 'warning/warning.js'));

    const manifest = read(`manifests/manifest.${t}.json`);
    write(path.join(distRoot, 'manifest.json'), manifest);

    zipDir(distRoot, path.join(DIST, `scamshield-${t}.zip`));
    fs.copyFileSync(path.join(DIST, `scamshield-${t}.zip`), path.join(EXTENSION_FILES, `scamshield-${t}.zip`));
    verifyPackage(t, distRoot, path.join(EXTENSION_FILES, `scamshield-${t}.zip`));
    console.log('verified ' + t + ' package');
  }
  console.log('build ok');
})().catch((err) => { console.error(err); process.exit(1); });
