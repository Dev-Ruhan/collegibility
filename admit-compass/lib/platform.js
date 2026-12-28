/*
 * platform.js — the only file that knows where the app is running: Chrome extension, website, or phone app.
 * The rest of the app calls Platform.storage / Platform.saveFile and never touches a platform API directly.
 *   extension  chrome.storage.local, file download
 *   web        localStorage, file download (copy to clipboard where a page may not download)
 *   native     Capacitor Preferences, the system share sheet, Android back button, status bar colour
 */
(function (root) {
  'use strict';

  const KEY = 'profile';
  const cap = root.capacitorExports || null; // loaded only in the phone build
  const isExtension = typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
  const kind = cap ? 'native' : isExtension ? 'extension' : 'web';

  const local = {
    async get() { try { return JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    async set(p) { try { root.localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch (e) { return false; } },
    async clear() { try { root.localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
  };
  const extension = {
    async get() { try { return (await chrome.storage.local.get(KEY))[KEY] || null; } catch (e) { return local.get(); } },
    async set(p) { try { await chrome.storage.local.set({ [KEY]: p }); return true; } catch (e) { return local.set(p); } },
    async clear() { try { await chrome.storage.local.remove(KEY); } catch (e) { /* ignore */ } await local.clear(); }
  };
  const prefs = () => root.capacitorPreferences.Preferences;
  const native = {
    async get() { try { return JSON.parse((await prefs().get({ key: KEY })).value || 'null'); } catch (e) { return null; } },
    async set(p) { try { await prefs().set({ key: KEY, value: JSON.stringify(p) }); return true; } catch (e) { return false; } },
    async clear() { try { await prefs().remove({ key: KEY }); } catch (e) { /* ignore */ } }
  };

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /** Hands the student a copy of their data. Returns the message to show, or '' if they cancelled. */
  async function saveFile(name, text) {
    if (kind === 'native') {
      let uri;
      try {
        ({ uri } = await root.capacitorFilesystemPluginCapacitor.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }));
      } catch (e) { return 'The file could not be created. Free up some space and try again.'; }
      try { await root.capacitorShare.Share.share({ title: 'Collegibility profile', files: [uri], dialogTitle: 'Save or send your profile' }); return 'Profile exported.'; }
      catch (e) { return /cancel/i.test(String(e && e.message)) ? '' : 'Sharing is not available on this device.'; }
    }
    if (kind === 'web' && root.self !== root.top) { // embedded pages are not allowed to start downloads
      try { await navigator.clipboard.writeText(text); return 'Profile copied. Paste it into a file ending in .json to import it later.'; }
      catch (e) { return 'This page cannot export here. Open the full site to export.'; }
    }
    download(name, text);
    return kind === 'extension' ? 'Profile exported as a file on your computer.' : 'Profile exported to your downloads.';
  }

  /** onBack returns true when it handled the Android back button; otherwise the app goes to the background. */
  function start(onBack) {
    document.documentElement.dataset.platform = kind;
    if (kind !== 'native') return;
    const App = root.capacitorApp && root.capacitorApp.App;
    if (App) Promise.resolve(App.addListener('backButton', () => { if (!onBack()) Promise.resolve(App.minimizeApp()).catch(() => {}); })).catch(() => {});
  }
  function ready() {
    const S = root.capacitorSplashScreen && root.capacitorSplashScreen.SplashScreen;
    if (kind === 'native' && S) Promise.resolve(S.hide()).catch(() => {});
  }
  function setDark(dark) {
    if (cap && cap.SystemBars) Promise.resolve(cap.SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' })).catch(() => {});
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = dark ? '#0f141b' : '#eef1ec';
  }

  root.Platform = {
    kind,
    place: kind === 'extension' ? 'this computer' : 'this device',
    storage: { extension, web: local, native }[kind],
    saveFile, start, ready, setDark
  };
})(self);
