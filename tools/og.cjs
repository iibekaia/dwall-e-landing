/**
 * Draws the image that social networks show for a shared link: media/<lang>/og.jpg, 1200 × 630.
 *
 *   npm run og          (after "npm run record": it uses the posters of the clips)
 *
 * Title and subject names come from texts.cjs, colours are the dark theme of styles.css.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const TEXTS = require('./texts.cjs');

const ROOT = path.resolve(__dirname, '..');
const url = (file) => pathToFileURL(path.join(ROOT, file)).href;

const page = (lang) => {
  const t = TEXTS[lang];
  return `<!DOCTYPE html><html lang="${lang}" data-theme="dark"><meta charset="utf-8" />
<link rel="stylesheet" href="${url('styles.css')}" />
<style>
  html, body { width: 1200px; height: 630px; margin: 0; overflow: hidden; }
  header { all: unset; position: absolute; left: 60px; right: 60px; top: 44px; display: flex; align-items: center; gap: 28px; }
  header img { width: 128px; height: 128px; }
  h1 { font-size: 54px; line-height: 1.16; letter-spacing: -0.01em; margin: 0; max-width: 900px; }
  .card { position: absolute; top: 208px; width: 526px; height: 366px; border-radius: 28px; overflow: hidden; background: var(--ground); outline: 2px solid var(--edge); }
  .card.physics { left: 60px; } .card.biology { right: 60px; }
  .view { height: 226px; background-repeat: no-repeat; background-color: #0b0b0e; }
  .physics .view { background-image: url('${url(`media/${lang}/solar-system.jpg`)}'); background-size: cover; background-position: center; }
  .biology .view { background-image: url('${url(`media/${lang}/predator-prey.jpg`)}'); background-size: 178% auto; background-position: 50% 26%; }
  h2 { color: var(--accent); font-size: 50px; margin: 18px 32px 0; line-height: 1.2; }
  p { color: var(--text); font-size: 24px; font-weight: 600; margin: 2px 32px 0; }
</style>
<header><img src="${url('assets/icon-256.png')}" /><h1>${t['hero.title']}</h1></header>
${['physics', 'biology'].map((id) => `<div class="card ${id}"><div class="view"></div><h2>${t[`${id}.name`]}</h2><p>${id}.dwall-e.ge</p></div>`).join('')}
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
