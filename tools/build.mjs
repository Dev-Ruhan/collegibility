/*
 * build.mjs — makes every version of Collegibility from the one source folder (../admit-compass).
 *   dist/extension/ + dist/collegibility-extension.zip   Chrome Web Store upload
 *   dist/web/                                            website (installable, works offline)
 *   mobile/www/                                          screens bundled into the Android and iOS apps
 * No dependencies. Run: node tools/build.mjs
 * Set RELEASE=1 to stop the build when the public contact details are missing.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, crc32 } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'admit-compass');
const read = (p) => readFileSync(p, 'utf8');
const put = (p, data) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
const version = JSON.parse(read(join(SRC, 'manifest.json'))).version;

/** Copies a file or folder one file at a time, which also works when the target already exists on Windows. */
function copy(from, to) {
  if (statSync(from).isDirectory()) for (const n of readdirSync(from)) copy(join(from, n), join(to, n));
  else put(to, readFileSync(from));
}
const SHARED = ['app.css', 'app.js', 'app-config.js', 'pages.js', 'privacy.html', 'support.html', 'data', 'lib'];
const copyShared = (out) => { for (const f of SHARED) copy(join(SRC, f), join(out, f)); };
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

if (!/supportEmail: '[^'@\s]+@[^'\s]+'/.test(read(join(SRC, 'app-config.js')))) {
  const msg = 'admit-compass/app-config.js has no supportEmail. The app stores require a public contact.';
  if (process.env.RELEASE) { console.error('STOPPED: ' + msg); process.exit(1); }
  console.warn('Note: ' + msg);
}

/** app.html becomes index.html outside the extension, so links back to it change too. */
function writePages(out, { head = '', native = '', web = '' }) {
  put(join(out, 'index.html'), read(join(SRC, 'app.html')).replace('<!-- build:head -->', head).replace('<!-- build:native -->', native).replace('<!-- build:web -->', web));
  for (const f of ['privacy.html', 'support.html']) put(join(out, f), read(join(SRC, f)).replaceAll('app.html', './').replace('icons/icon48.png', 'icons/icon-192.png'));
}

/* ---------- 1. Chrome extension ---------- */
{
  const out = join(ROOT, 'dist', 'extension');
  copyShared(out);
  for (const f of ['manifest.json', 'background.js', 'app.html', 'icons']) copy(join(SRC, f), join(out, f));
  const files = walk(out).map((p) => [relative(out, p).split(sep).join('/'), readFileSync(p)]);
  put(join(ROOT, 'dist', 'collegibility-extension.zip'), zip(files));
  console.log(`extension  v${version}  dist/collegibility-extension.zip (${files.length} files)`);
}

/* ---------- 2. Website ---------- */
{
  const out = join(ROOT, 'dist', 'web');
  copyShared(out);
  copy(join(ROOT, 'assets', 'web'), join(out, 'icons'));
  const desc = 'See which colleges you meet the standards for and where you are most likely to get in. Free, private, no account.';
  writePages(out, {
    head: `<meta name="description" content="${desc}">
  <meta property="og:title" content="Collegibility">
  <meta property="og:description" content="${desc}">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icons/icon-192.png">
  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">`,
    web: '<script src="register-sw.js"></script>'
  });
  put(join(out, 'manifest.webmanifest'), JSON.stringify({
    id: './', name: 'Collegibility', short_name: 'Collegibility', description: desc, start_url: './', scope: './', display: 'standalone',
    background_color: '#eef1ec', theme_color: '#eef1ec', categories: ['education'],
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }, null, 2));
  put(join(out, 'register-sw.js'), "if ('serviceWorker' in navigator && self === top) navigator.serviceWorker.register('sw.js').catch(() => {});\n");
  put(join(out, '.nojekyll'), '');
  const files = walk(out).map((p) => relative(out, p).split(sep).join('/')).filter((f) => f !== 'sw.js' && f !== '.nojekyll').sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
  put(join(out, 'sw.js'), `/* Built by tools/build.mjs. Keeps the site working offline; a new build replaces the old copy. */
const CACHE = 'collegibility-${hash.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('collegibility-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
`);
  console.log(`website    v${version}  dist/web (${files.length + 1} files)`);
}

/* ---------- 3. Screens for the phone apps ---------- */
{
  const mods = join(ROOT, 'mobile', 'node_modules', '@capacitor');
  if (!existsSync(join(mods, 'core'))) console.warn('phone apps skipped: run "npm ci" in the mobile folder first.');
  else {
    const out = join(ROOT, 'mobile', 'www');
    copyShared(out);
    copy(join(ROOT, 'assets', 'web', 'icon-192.png'), join(out, 'icons', 'icon-192.png'));
    const libs = [['core', 'capacitor.js'], ['synapse', 'synapse.js'], ...['app', 'preferences', 'filesystem', 'share', 'splash-screen'].map((p) => [p, 'plugin.js'])];
    for (const [p, f] of libs) put(join(out, 'vendor', p + '.js'), read(join(mods, p, 'dist', f)).replace(/\/\/# sourceMappingURL=.*\s*$/, '') + (p === 'synapse' ? '\nvar synapse = globalThis.outsystemsSynapse; // the name the filesystem plugin expects\n' : ''));
    put(join(out, 'vendor', 'LICENSES.txt'), libs.map(([p]) => join(mods, p, 'LICENSE')).filter(existsSync).map(read).join('\n\n'));
    writePages(out, { native: libs.map(([p]) => `<script src="vendor/${p}.js"></script>`).join('\n  ') });
    // Shown by Android only when the phone's built-in browser is too old to run the app.
    put(join(out, 'update-webview.html'), '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Update needed</title><body style="font:18px sans-serif;padding:40px 24px"><h1>One update needed</h1><p>Collegibility needs a newer version of Android System WebView. Open Google Play, search for "Android System WebView" and "Google Chrome", tap Update on both, then reopen this app.</p>');
    console.log(`phone apps v${version}  mobile/www`);
  }
}

/** Minimal ZIP writer, so the build needs nothing installed. */
function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), body = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8);
    h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    const c = Buffer.alloc(14); c.writeUInt32LE(offset, 10);
    central.push(Buffer.from('504b01021400', 'hex'), h, c, n);
    parts.push(Buffer.from('504b0304', 'hex'), h, n, body);
    offset += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}
