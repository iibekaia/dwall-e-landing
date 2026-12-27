/**
 * Builds data/topics.json from the dwall-e sources: for every subject (physics, biology) all topics of its catalog
 * with their category, whether the simulation is ready, the "important" flag, and the title and summary in
 * Georgian and English.
 *
 *   npm run data            (DWALLE = path of the dwall-e project, default ../dwall-e)
 *
 * Run it again when topics are added to an app; the page itself never reads the app sources.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const APPS = path.join(path.resolve(ROOT, process.env.DWALLE ?? path.join('..', 'dwall-e')), 'apps');
const LANGS = ['ka', 'en'];

function readSubject(id) {
  const app = path.join(APPS, id, 'src', 'app');
  const catalog = fs.readFileSync(path.join(app, 'simulations', 'simulation-catalog.ts'), 'utf8');
  const categories = fs.readFileSync(path.join(app, 'content', 'categories.ts'), 'utf8');
  const text = Object.fromEntries(
    LANGS.map((lang) => [lang, JSON.parse(fs.readFileSync(path.join(app, 'content', 'i18n', `${lang}.json`), 'utf8'))]),
  );

  // An entry starts at "id: '…'" and ends where the next one starts. This keeps the teaching order.
  const starts = [...catalog.matchAll(/\bid:\s*'([^']+)'/g)];
  const entries = starts.map((m, i) => {
    const body = catalog.slice(m.index, starts[i + 1]?.index);
    return {
      id: m[1],
      category: /category:\s*'([^']+)'/.exec(body)?.[1],
      ready: /\bload:/.test(body),
      important: /important:\s*true/.test(body),
    };
  });
  const order = [...categories.matchAll(/defineCategory\('([^']+)'/g)].map((m) => m[1]);
  if (!entries.length || new Set(entries.map((e) => e.id)).size !== entries.length) {
    throw new Error(`${id}: the catalog is empty or contains duplicate topic ids.`);
  }
  for (const entry of entries) {
    if (!order.includes(entry.category)) throw new Error(`${id}: unknown category for ${entry.id}: ${entry.category}`);
    for (const lang of LANGS) {
      const t = text[lang].catalog[entry.id];
      if (!t?.title || !t?.summary) throw new Error(`${id}: missing ${lang} catalog translation for ${entry.id}`);
    }
  }

  const both = (read) => Object.fromEntries(LANGS.map((lang) => [lang, read(text[lang])]));
  return {
    id,
    count: entries.length,
    ready: entries.filter((e) => e.ready).length,
    categories: order.map((category) => ({
      id: category,
      name: both((t) => t.category[category].name),
      topics: entries
        .filter((e) => e.category === category)
        .map((e) => ({
          id: e.id,
          ready: e.ready,
          important: e.important,
          title: both((t) => t.catalog[e.id].title),
          summary: both((t) => t.catalog[e.id].summary),
        })),
    })),
  };
}

const data = { generated: new Date().toISOString().slice(0, 10), subjects: ['physics', 'biology'].map(readSubject) };
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'topics.json'), JSON.stringify(data, null, 1) + '\n');
for (const s of data.subjects) console.log(`${s.id}: ${s.ready}/${s.count} topics in ${s.categories.length} categories`);
