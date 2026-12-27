/**
 * Records the landing page media from the production builds of the dwall-e apps (physics and biology).
 *
 *   npm run record          (see package.json; needs the dwall-e project next to this one, with both apps built)
 *
 * For every clip in clips.json and every language it opens the simulation in a hidden, off-screen Electron
 * window (full-screen view, dark theme), films the scene with the browser's own MediaRecorder and writes
 *   media/<lang>/<id>.mp4 and <id>.jpg (poster).
 * It also takes screenshots of the app: media/<lang>/screen-*.jpg. Nothing is downloaded: Electron already
 * contains the video encoders.
 *
 * Environment (optional): DWALLE = path of the dwall-e project (default ../dwall-e), DIST = folder with the builds
 * (default DWALLE/dist),
 * ONLY = comma-separated clip ids (no screenshots then), SHOTS = comma-separated screenshot names, LANGS = ka,en, SCREENS = 0 to skip the screenshots, CLIPS = 0 to take
 * only the screenshots,
 * LOG = name of the log file (to run several recordings at once),
 * SOFTWARE_GL = 1 to draw WebGL on the CPU (SwiftShader) on machines without a usable GPU, where 3D scenes come out black.
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HERE = __dirname;
const ROOT = path.resolve(HERE, '..');
const DWALLE = path.resolve(ROOT, process.env.DWALLE ?? path.join('..', 'dwall-e'));
const BUILDS = path.resolve(process.env.DIST ?? path.join(DWALLE, 'dist'));
// Every subject is an app of its own: its build folder and the prefix of its saved data.
const SUBJECTS = {
  physics: { dist: path.join(BUILDS, 'dwall-e', 'browser'), storage: 'dwall-e:' },
  biology: { dist: path.join(BUILDS, 'biology', 'browser'), storage: 'dwall-e-biology:' },
};
const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, 'clips.json'), 'utf8'));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const SHOTS = process.env.SHOTS ? process.env.SHOTS.split(',') : null;
const LANGS = (process.env.LANGS ?? 'ka,en').split(',');
const SCREENS = process.env.SCREENS !== '0';
const CLIPS = process.env.CLIPS !== '0';
const LOG = path.join(HERE, process.env.LOG ?? 'record.log');
const SOFTWARE_GL = process.env.SOFTWARE_GL === '1';
let failures = 0;
if (SOFTWARE_GL) {
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
}
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const TEXT = {
  ka: { fullscreen: 'სრულ ეკრანზე', start: 'დაწყება' },
  en: { fullscreen: 'Full screen', start: 'Play' },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => fs.appendFileSync(LOG, a.join(' ') + '\n');

// A tiny static server per app build (single-page app: unknown paths serve index.html).
const serve = (dist) => http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(dist, url);
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/** Page-side helpers. __find prefers a button whose text is exactly the given text. */
const HELPERS = `
  window.__find = (text) => {
    const all = [...document.querySelectorAll('button, [role=button], label')];
    const names = (b) => [(b.textContent || '').trim(), b.getAttribute('title') || '', b.getAttribute('aria-label') || ''];
    return all.find((b) => names(b).some((x) => x === text)) ?? all.find((b) => names(b).some((x) => x.includes(text)));
  };
  window.__select = (value) => {
    const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === value));
    if (!s) return false;
    s.value = value;
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  window.__scene = () => {
    const c = [...document.querySelectorAll('canvas')].map((x) => x.parentElement.getBoundingClientRect()).filter((r) => r.width > 100).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return c ? { x: Math.round(c.x) + 3, y: Math.round(c.y) + 3, width: Math.round(c.width) - 6, height: Math.round(c.height) - 6 } : null;
  };
  true;
`;

// annotations: false hides the drawing pen from the films; the screenshots keep it, as the app shows it.
async function openApp(win, { base, storage }, lang, route, { annotations = true, theme = CONFIG.theme } = {}) {
  await win.loadURL(base + '/');
  await win.webContents.executeJavaScript(
    `localStorage.setItem('${storage}settings', JSON.stringify({ version: 2, theme: '${theme}', language: '${lang}', level: '${CONFIG.level}', levelChosen: true, fontScale: 1, reducedMotion: false, theoryMarker: true, annotations: ${annotations}, volume: 0 })); true`,
  );
  await win.loadURL(base + route);
  await wait(2500);
  await win.webContents.executeJavaScript(HELPERS);
}

async function recordClip(win, recorder, site, lang, clip, outDir) {
  const t = TEXT[lang];
  await openApp(win, site, lang, '/sim/' + clip.id, { annotations: false });
  for (const action of clip.actions ?? []) {
    if (action.select) await win.webContents.executeJavaScript(`window.__select(${JSON.stringify(action.select)})`);
    if (action.clickText) await win.webContents.executeJavaScript(`(window.__find(${JSON.stringify(action.clickText)}) || {}).click?.(); true`);
    await wait(600);
  }
  // Toasts (e.g. a challenge completed by an action) and the full-screen button are hidden from the film.
  await win.webContents.insertCSS('.animate-toast-in { display: none !important; }');
  await win.webContents.executeJavaScript(
    `(() => { const b = window.__find(${JSON.stringify(t.fullscreen)}); if (b) { b.click(); setTimeout(() => (b.style.visibility = 'hidden'), 50); } return true; })()`,
  );
  await wait(2000);
  // Keep the presentation background free of planet names, dates and scale captions.
  if (clip.hideLabels) await win.webContents.insertCSS('.sim-label { display: none !important; }');
  if ((clip.actions ?? []).some((a) => a.start)) {
    const started = await win.webContents.executeJavaScript(`(() => { const button = window.__find(${JSON.stringify(t.start)}); if (!button) return false; button.click(); return true; })()`);
    if (!started) throw new Error('Play button not found for ' + clip.id);
  }
  // "warmup" seconds pass before the film starts, so it opens in the middle of the action.
  await wait((clip.warmup ?? 0.4) * 1000);
  const rect = await win.webContents.executeJavaScript('window.__scene()');
  if (!rect) throw new Error('no scene canvas for ' + clip.id);

  const scale = Math.min(1, CONFIG.width / rect.width);
  const width = Math.round((rect.width * scale) / 2) * 2;
  const height = Math.round((rect.height * scale) / 2) * 2;
  let recording = false;
  let poster = null;
  let frames = 0;
  let firstFrame = null;
  let changedPixels = 0;
  const onPaint = (_e, _dirty, image) => {
    if (!recording) return;
    const crop = image.crop(rect);
    frames++;
    if (clip.requireMotion && (!firstFrame || frames % CONFIG.fps === 0)) {
      const pixels = crop.resize({ width: 640, height: 360 }).toBitmap();
      if (!firstFrame) firstFrame = pixels;
      else if (frames > CONFIG.fps * 2) {
        let changed = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (Math.abs(pixels[i] - firstFrame[i]) + Math.abs(pixels[i + 1] - firstFrame[i + 1]) + Math.abs(pixels[i + 2] - firstFrame[i + 2]) > 90) changed++;
        }
        changedPixels = Math.max(changedPixels, changed);
      }
    }
    if (frames === Math.round(CONFIG.fps * 1.5) || !poster) poster = crop.resize({ width, height, quality: 'best' }).toJPEG(85);
    recorder.webContents.send('frame', crop.toJPEG(92));
  };
  win.webContents.on('paint', onPaint);
  const done = new Promise((resolve) => ipcMain.once('recorded', (_e, data) => resolve(data)));
  recorder.webContents.send('start', { width, height, fps: CONFIG.fps, bitrate: CONFIG.bitrate });
  await wait(300);
  recording = true;
  win.webContents.invalidate();
  await wait(clip.seconds * 1000);
  recording = false;
  recorder.webContents.send('stop');
  const data = await done;
  win.webContents.off('paint', onPaint);
  if (clip.requireMotion && changedPixels < 30) throw new Error(`Static recording for ${clip.id}: only ${changedPixels} changed pixels`);
  fs.writeFileSync(path.join(outDir, clip.id + '.mp4'), Buffer.from(data.mp4));
  if (poster) fs.writeFileSync(path.join(outDir, clip.id + '.jpg'), poster);
  log(lang, clip.id, `${width}x${height}`, 'frames', frames, frames < clip.seconds * 5 ? 'WARNING: almost no motion' : 'ok', 'mp4', data.mp4.byteLength);
  if (clip.requireMotion) log(lang, clip.id, 'motion verified:', changedPixels, 'changed pixels at 640x360');
}

async function screenshots(sites, lang, outDir) {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { offscreen: true, backgroundThrottling: false } });
  for (const shot of CONFIG.screens.filter((x) => !SHOTS || SHOTS.includes(x.name))) {
    await openApp(win, sites[shot.subject], lang, shot.route);
    // Buttons to press first, by their text in each language (for example, open a ready experiment and run it).
    for (const text of shot.clicks?.[lang] ?? []) {
      const found = await win.webContents.executeJavaScript(`(() => { const b = window.__find(${JSON.stringify(text)}); b?.click(); return !!b; })()`);
      if (!found) throw new Error(`Button "${text}" not found for the ${shot.name} screenshot`);
      await wait(600);
    }
    await win.webContents.executeJavaScript(`document.activeElement?.blur(); document.querySelectorAll('*').forEach((el) => el.scrollTop && (el.scrollTop = 0)); true`);
    await wait(shot.wait ?? 1500);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, `screen-${shot.name}.jpg`), image.resize({ width: 1440, quality: 'best' }).toJPEG(84));
    log(lang, 'screen', shot.name);
  }
  win.destroy();
}

app.whenReady().then(async () => {
  fs.writeFileSync(LOG, '');
  const servers = [];
  const sites = {};
  try {
    for (const [subject, { dist, storage }] of Object.entries(SUBJECTS)) {
      if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error(`The ${subject} build was not found at ${dist}: build it in ${DWALLE}`);
      const server = serve(dist);
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      servers.push(server);
      sites[subject] = { base: `http://127.0.0.1:${server.address().port}`, storage };
    }
    const recorder = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false },
    });
    await recorder.loadFile(path.join(HERE, 'recorder.html'));
    for (const lang of LANGS) {
      const outDir = path.join(ROOT, 'media', lang);
      fs.mkdirSync(outDir, { recursive: true });
      const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { offscreen: true, backgroundThrottling: false } });
      win.webContents.setFrameRate(CONFIG.fps);
      for (const clip of CONFIG.clips.filter((c) => CLIPS && (!ONLY || ONLY.includes(c.id)))) {
        try {
          await recordClip(win, recorder, sites[clip.subject ?? 'physics'], lang, clip, outDir);
        } catch (e) {
          failures++;
          log('FAILED', lang, clip.id, e.stack);
        }
      }
      win.destroy();
      if (SCREENS && !ONLY) await screenshots(sites, lang, outDir);
    }
    log('DONE');
  } catch (e) {
    failures++;
    log('ERROR', e.stack);
  }
  servers.forEach((server) => server.close());
  app.exit(failures ? 1 : 0);
});
