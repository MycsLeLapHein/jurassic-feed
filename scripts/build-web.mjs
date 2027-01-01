import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const STATIC_FILES = [
  'manifest.webmanifest',
  'sw.js',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

let html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const verMatch = html.match(/const\s+APP_VER\s*=\s*['"]([^'"]+)['"]/);
const appVersion = verMatch ? verMatch[1] : '2.6';

const buildNum = Math.max(1, Number.parseInt(process.env.BUILD_NUM || process.env.GITHUB_RUN_NUMBER || '1', 10) || 1);
const nativeVersionCode = Math.max(1, Number.parseInt(process.env.NATIVE_VERSION_CODE || String(buildNum), 10) || buildNum);
const ghRepo = (process.env.GITHUB_REPOSITORY || 'MycsLeLapHein/jurassic-feed').trim();

html = html.replace(
  /const\s+APP_BUILD\s*=\s*\d+\s*;/,
  `const APP_BUILD=${buildNum};`
);
html = html.replace(
  /const\s+APP_GH_REPO\s*=\s*['"][^'"]*['"]\s*;/,
  `const APP_GH_REPO='${ghRepo.replace(/'/g, '')}';`
);

fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');

const iconsSrc = path.join(rootDir, 'assets', 'icons');
if (fs.existsSync(iconsSrc)) {
  fs.cpSync(iconsSrc, path.join(distDir, 'assets', 'icons'), { recursive: true });
}

for (const file of STATIC_FILES) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distDir, file));
  }
}

const versionInfo = {
  appVersion,
  build: buildNum,
  nativeVersionCode,
  repo: ghRepo,
  releasedAt: new Date().toISOString(),
  webBundle: 'web-bundle.zip',
  apk: 'jurassic-feed.apk',
};

fs.writeFileSync(
  path.join(distDir, 'version.json'),
  JSON.stringify(versionInfo, null, 2) + '\n',
  'utf8'
);

console.log(`Web bundle ready in dist/ (v${appVersion}, build ${buildNum}, repo ${ghRepo})`);
