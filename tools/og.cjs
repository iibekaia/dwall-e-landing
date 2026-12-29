/**
 * Draws the image that social networks show for a shared link: media/<lang>/og.jpg, 1200 × 630.
 *
 *   npm run og          (after a change of the first scene or its title)
 *
 * It is the first scene of the page: sky, robot and parachute come from index.html, the title from texts.cjs.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const TEXTS = require('./texts.cjs');

const ROOT = path.resolve(__dirname, '..');
const url = (file) => pathToFileURL(path.join(ROOT, file)).href;

const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sky = INDEX.match(/id="top"[\s\S]*?(<svg class="art"[\s\S]*?<\/svg>)/)[1];
const robot = INDEX.match(/<div class="sway">[\s\S]*?<\/svg><\/div>\s*<\/div>/)[0].replace('assets/icon-512.png', url('assets/icon-512.png'));

const page = (lang) => {
  const t = TEXTS[lang];
  return `<!DOCTYPE html><html lang="${lang}"><meta charset="utf-8" />
<link rel="stylesheet" href="${url('styles.css')}" />
<style>
  html, body { width: 1200px; height: 630px; margin: 0; overflow: hidden; }
  .space { position: absolute; inset: 0; }
  h1 { position: absolute; left: 60px; top: 74px; width: 640px; font-size: 74px; }
  p { position: absolute; left: 64px; top: 336px; font-size: 34px; font-weight: 700; }
  .robot-place { position: absolute; left: 730px; top: 262px; width: 270px; }
  .robot-place .sway { animation: none; rotate: 4deg; }
</style>
<div class="space">${sky}</div>
<h1>${t['hero.title']}</h1>
<p>dwall-e: ${t['physics.name']}${lang === 'ka' ? ' და ' : ' and '}${t['biology.name'].toLowerCase()}</p>
<div class="robot-place">${robot}</div>
</html>`;
};

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {}); // the next language still needs the app
app.whenReady().then(async () => {
  const temp = path.join(__dirname, 'og.tmp.html');
  try {
    for (const lang of ['ka', 'en']) {
      fs.writeFileSync(temp, page(lang));
      const win = new BrowserWindow({ width: 1200, height: 630, useContentSize: true, frame: false, show: false, webPreferences: { offscreen: true } });
      await win.loadFile(temp);
      await win.webContents.executeJavaScript('document.fonts.ready.then(() => 0)');
      await new Promise((r) => setTimeout(r, 600));
      const image = (await win.webContents.capturePage()).resize({ width: 1200, height: 630 });
      fs.writeFileSync(path.join(ROOT, 'media', lang, 'og.jpg'), image.toJPEG(88));
      win.destroy();
    }
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  } finally {
    fs.rmSync(temp, { force: true });
  }
});
