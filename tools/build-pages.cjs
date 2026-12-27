/**
 * Fills the page with its texts and writes one static page per language:
 *
 *   index.html     Georgian (also the template: edit this file, then run the script again)
 *   en/index.html  English (generated, do not edit)
 *   sitemap.xml
 *
 *   npm run pages
 *
 * Texts come from tools/texts.cjs and topics from data/topics.json. Attributes the script reads:
 *   data-i18n="key"         text of the element
 *   data-i18n-title="key"   title and aria-label;  data-i18n-label="key": aria-label only
 *   data-topic="id"         title of a topic
 *   data-clip="id"          poster and source of a video;  data-shot="name": an app screenshot (data-alt = text key)
 *   data-map="subject"      the list of all topics of a subject
 * The <!-- seo --> block in <head> gets the title, description, canonical and hreflang links, Open Graph tags and
 * JSON-LD. The result needs no JavaScript to be read. Running the script twice gives the same result.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://dwall-e.ge/';
const APPS = { physics: 'https://physics.dwall-e.ge/', biology: 'https://biology.dwall-e.ge/' };
const RELEASES = 'https://github.com/iibekaia/dwall-e-releases/releases/latest/download/';
const PAGES = { ka: { dir: '', locale: 'ka_GE' }, en: { dir: 'en/', locale: 'en_US' } };

const TEXT = require('./texts.cjs');
const { subjects } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'topics.json'), 'utf8'));
const subjectById = Object.fromEntries(subjects.map((s) => [s.id, s]));
const { physics, biology } = subjectById;
const topicById = new Map(subjects.flatMap((s) => s.categories.flatMap((c) => c.topics.map((t) => [t.id, t]))));
const NUMBERS = {
  physics: physics.ready,
  physicsAreas: physics.categories.length,
  biology: biology.ready,
  biologyPlanned: biology.count - biology.ready,
  biologyAreas: biology.categories.length,
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** The text of a key with its numbers filled in. A missing key is an error, not an empty element on the page. */
function textOf(lang, key) {
  const text = TEXT[lang][key];
  if (text === undefined) throw new Error(`Missing ${lang} text: ${key}`);
  return text.replace(/\{(\w+)\}/g, (all, name) => NUMBERS[name] ?? all);
}
function topicTitle(lang, id) {
  const topic = topicById.get(id);
  if (!topic) throw new Error(`Unknown topic: ${id}`);
  return topic.title[lang];
}

function seoBlock(lang) {
  const text = (key) => textOf(lang, key);
  const url = SITE + PAGES[lang].dir;
  const image = `${SITE}media/${lang}/og.jpg`;
  const organization = { '@id': SITE + '#organization' };
  const app = (id) => ({
    '@type': 'WebApplication',
    '@id': APPS[id] + '#app',
    name: `dwall-e: ${text(`${id}.name`)}`,
    description: text(`${id}.line`),
    url: APPS[id],
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: id === 'physics' ? 'Physics simulation' : 'Biology simulation',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and WebGL',
    inLanguage: Object.keys(PAGES),
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'GEL' },
    audience: { '@type': 'EducationalAudience', educationalRole: ['student', 'teacher'] },
    typicalAgeRange: '10-18',
    about: { '@type': 'Thing', name: text(`${id}.name`) },
    // Only what is ready: planned topics are not features yet.
    featureList: subjectById[id].categories.flatMap((c) => c.topics.filter((t) => t.ready).map((t) => t.title[lang])),
    ...(id === 'physics' && { downloadUrl: RELEASES + 'dwall-e-Setup.exe', screenshot: `${SITE}media/${lang}/screen-simulation.jpg` }),
    ...(id === 'biology' && { screenshot: `${SITE}media/${lang}/screen-biology.jpg` }),
    publisher: organization,
  });
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': SITE + '#website', url: SITE, name: 'dwall-e', inLanguage: Object.keys(PAGES), publisher: organization },
      {
        '@type': 'Organization',
        ...organization,
        name: 'dwall-e',
        url: SITE,
        logo: SITE + 'assets/icon-512.png',
        email: 'info@dwall-e.ge',
        sameAs: ['https://github.com/iibekaia/dwall-e-releases'],
      },
      app('physics'),
      app('biology'),
    ],
  };
  const title = esc(text('docTitle'));
  const description = esc(text('meta.description'));
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...Object.keys(PAGES).map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE + PAGES[l].dir}" />`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="dwall-e" />`,
    `<meta property="og:locale" content="${PAGES[lang].locale}" />`,
    ...Object.keys(PAGES).filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${PAGES[l].locale}" />`),
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(text('og.alt'))}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<script type="application/ld+json">${json(jsonLd)}</script>`,
  ]
    .map((line) => '    ' + line)
    .join('\n');
}

/** Every area is a <details>: the page stays short, and the topics are still in the text. Ready topics are links. */
function topicMap(lang, subject) {
  const mixed = subject.ready < subject.count;
  return subject.categories
    .map((c) => {
      const items = c.topics.map((t) => {
        const mark = t.important ? ` <small>${esc(textOf(lang, 'map.important'))}</small>` : mixed && t.ready ? ` <small>${esc(textOf(lang, 'map.ready'))}</small>` : '';
        const title = esc(t.title[lang]);
        const name = t.ready ? `<a href="${APPS[subject.id]}sim/${t.id}">${title}</a>` : `<span>${title}</span>`;
        return `<li title="${esc(t.summary[lang])}">${name}${mark}</li>`;
      });
      const ready = mixed && c.topics.some((t) => t.ready);
      return `<details class="area${ready ? ' has-ready' : ''}"${ready ? ' open' : ''}><summary><span>${esc(c.name[lang])}</span><small>${c.topics.length} ${esc(textOf(lang, 'map.count'))}</small></summary><ul>${items.join('')}</ul></details>`;
    })
    .join('');
}

/** Sets an attribute of an opening tag, or adds it. */
function setAttr(tag, name, value) {
  const attr = `${name}="${esc(value)}"`;
  const existing = new RegExp(`(\\s)${name}="[^"]*"`);
  return existing.test(tag) ? tag.replace(existing, (_, space) => space + attr) : tag.replace(/\s*(\/?)>$/, (_, slash) => ` ${attr}${slash ? ' /' : ''}>`);
}

function render(template, lang) {
  const text = (key) => textOf(lang, key);
  const media = (name) => `media/${lang}/${name}`;
  const demo = Object.fromEntries(Object.keys(TEXT[lang]).filter((k) => k.startsWith('demo.')).map((k) => [k.slice(5), text(k)]));
  let html = template
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/(<!-- seo[^>]*-->\n)[\s\S]*?(\s*<!-- \/seo -->)/, (_, open, close) => `${open}${seoBlock(lang)}${close.startsWith('\n') ? close : '\n' + close}`)
    .replace(/(<(\w+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2>)/g, (_, open, _tag, key, close) => open + esc(text(key)) + close)
    .replace(/<[^>]*\bdata-i18n-title="([^"]+)"[^>]*>/g, (tag, key) => setAttr(tag, 'title', text(key)))
    .replace(/<[^>]*\bclass="icon-btn close"[^>]*>/g, (tag) => setAttr(tag, 'aria-label', text('close')))
    .replace(/<[^>]*\bdata-i18n-label="([^"]+)"[^>]*>/g, (tag, key) => setAttr(tag, 'aria-label', text(key)))
    .replace(/<button[^>]*\bid="theme-toggle"[^>]*>/, (tag) => setAttr(setAttr(setAttr(tag, 'data-light', text('theme.light')), 'data-dark', text('theme.dark')), 'aria-label', text('theme.light')))
    .replace(/(<figcaption data-topic="([^"]+)">)[^<]*(<\/figcaption>)/g, (_, open, id, close) => open + esc(topicTitle(lang, id)) + close)
    .replace(/<figure [^>]*\bdata-open="([^"]+)"[^>]*>/g, (tag, id) => setAttr(tag, 'data-title', topicTitle(lang, id)))
    .replace(/<img [^>]*\bdata-shot="([^"]+)" data-alt="([^"]+)"[^>]*>/g, (_, shot, alt) =>
      `<img data-shot="${shot}" data-alt="${alt}" src="${media(`screen-${shot}.jpg`)}" alt="${esc(text(alt))}" width="1440" height="900" loading="lazy" />`)
    .replace(/<video data-clip="([^"]+)"[^>]*>[\s\S]*?<\/video>/g, (_, clip) =>
      `<video data-clip="${clip}" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true" poster="${media(`${clip}.jpg`)}"><source src="${media(`${clip}.mp4`)}" type="video/mp4" /></video>`)
    .replace(/<a data-lang="(\w+)"[^>]*>/g, (_, l) => {
      const href = lang === 'ka' ? PAGES[l].dir || './' : l === lang ? './' : '../' + PAGES[l].dir;
      return `<a data-lang="${l}" lang="${l}" hreflang="${l}" href="${href}"${l === lang ? ' aria-current="true"' : ''}>`;
    })
    .replace(/(<script type="application\/json" id="demo-text">)[\s\S]*?(<\/script>)/, (_, open, close) => open + json(demo) + close)
    .replace(/(<div class="topic-map" data-map="(\w+)">)[\s\S]*?(<\/div>)/g, (_, open, id, close) => open + topicMap(lang, subjectById[id]) + close);
  if (PAGES[lang].dir) {
    // Pages in a subfolder reach the shared files one level up.
    html = html
      .replace(/<html lang="en">/, '<!-- Generated by tools/build-pages.cjs from index.html. Do not edit. -->\n<html lang="en">')
      .replace(/\b(src|href|poster)="(?!https?:|mailto:|#|\.\.?\/|\/)([^"]+)"/g, '$1="../$2"');
  }
  return html;
}

const template = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
for (const lang of Object.keys(PAGES)) {
  const file = path.join(ROOT, PAGES[lang].dir, 'index.html');
  const html = render(template, lang);
  for (const [, url] of html.matchAll(/\b(?:src|poster)="((?!https?:)[^"]+)"/g)) {
    if (!fs.existsSync(path.join(path.dirname(file), url))) throw new Error(`${lang}: missing file ${url}`);
  }
  if (!fs.existsSync(path.join(ROOT, 'media', lang, 'og.jpg'))) throw new Error(`${lang}: missing media/${lang}/og.jpg, run "npm run og"`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const today = new Date().toISOString().slice(0, 10);
const alternates = Object.keys(PAGES)
  .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE + PAGES[l].dir}" />`)
  .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}" />`)
  .join('\n');
fs.writeFileSync(
  path.join(ROOT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PAGES)
  .map((l) => `  <url>\n    <loc>${SITE + PAGES[l].dir}</loc>\n    <lastmod>${today}</lastmod>\n${alternates}\n  </url>`)
  .join('\n')}
</urlset>
`,
);
console.log(`Pages written: ${Object.keys(PAGES).map((l) => PAGES[l].dir + 'index.html').join(', ')}, sitemap.xml`, NUMBERS);
