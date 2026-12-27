// dwall-e landing: language, theme, videos and presentation mode. No dependencies.
// The texts are already in the page (tools/build-pages.cjs writes one page per language).
(() => {
  const root = document.documentElement;
  const lang = root.lang;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(key) {
      try { return localStorage.getItem(key); } catch { return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, value); } catch {}
    },
  };
  const sections = [...document.querySelectorAll('[data-slide]')];
  // The section under the middle of the screen.
  const current = () => sections.findLastIndex((s) => s.getBoundingClientRect().top <= window.innerHeight / 2);

  /* ---------- Language: every language is a page of its own ---------- */
  document.querySelectorAll('[data-lang]').forEach((a) =>
    a.addEventListener('click', () => {
      store.set('dwall-e-landing-lang', a.dataset.lang);
      // Stay at the same section in the other language.
      const section = sections[current()];
      if (section && section.id !== 'top') a.hash = section.id;
    }),
  );

  /* ---------- The apps open in the language of this page ---------- */
  // Each app keeps its settings on its own address, so the language goes along in the link. The apps read it in
  // dwall-e/libs/core/src/subjects.ts (readSubjectLink). It is added on use: the links in the page stay clean.
  const carryLanguage = (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!link || !/^(physics|biology)\.dwall-e\.ge$/.test(link.hostname)) return;
    const url = new URL(link.href);
    url.searchParams.set('subject-chosen', '1');
    url.searchParams.set('language', lang);
    link.href = url.href;
  };
  // "pointerdown" comes before a middle click, the link menu and dragging; "click" covers the keyboard.
  for (const type of ['pointerdown', 'click']) document.addEventListener(type, carryLanguage, { capture: true });

  /* ---------- Theme ---------- */
  const themeToggle = document.getElementById('theme-toggle');
  const nameTheme = () => {
    const label = root.dataset.theme === 'dark' ? themeToggle.dataset.light : themeToggle.dataset.dark;
    themeToggle.title = label;
    themeToggle.setAttribute('aria-label', label);
  };
  themeToggle.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    window.applyTheme(theme);
    store.set('dwall-e-landing-theme', theme);
    nameTheme();
  });
  nameTheme();

  /* ---------- "Start" menu ---------- */
  const menu = document.querySelector('.start');
  document.addEventListener('click', (e) => {
    if (menu.open && !menu.contains(e.target)) menu.open = false;
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  /* ---------- Videos play only while they are on the screen ---------- */
  if (!reducedMotion) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) e.target.play().catch(() => {});
          else e.target.pause();
        }
      },
      { threshold: 0.35 },
    );
    document.querySelectorAll('video[data-clip]').forEach((v) => observer.observe(v));
  }

  /* ---------- A recording opens large, with a link to the simulation itself ---------- */
  const lightbox = document.getElementById('lightbox');
  const large = lightbox.querySelector('video');
  document.querySelectorAll('[data-open]').forEach((figure) => {
    const video = figure.querySelector('video');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'enlarge';
    button.setAttribute('aria-label', figure.dataset.title);
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>';
    video.after(button);
    button.addEventListener('click', () => {
      const { subject, open, title } = figure.dataset;
      large.poster = video.poster;
      large.src = video.querySelector('source').src;
      document.getElementById('lightbox-title').textContent = title;
      const link = lightbox.querySelector('a');
      link.href = `https://${subject}.dwall-e.ge/sim/${open}`;
      lightbox.classList.toggle('physics', subject === 'physics');
      lightbox.classList.toggle('biology', subject === 'biology');
      lightbox.showModal();
      large.play().catch(() => {});
    });
  });
  lightbox.querySelector('.close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', (e) => e.target === lightbox && lightbox.close());
  lightbox.addEventListener('close', () => large.pause());

  /* ---------- The download for this computer comes first ---------- */
  const agent = navigator.userAgent;
  const os = /android|iphone|ipad/i.test(agent) ? null : /windows/i.test(agent) ? 'windows' : /macintosh/i.test(agent) ? 'mac' : /linux/i.test(agent) ? 'linux' : null;
  const mine = os && document.querySelector(`.dl[data-os="${os}"]`);
  if (mine) {
    mine.classList.add('mine');
    mine.querySelector('.yours').hidden = false;
    mine.parentElement.parentElement.prepend(mine.parentElement);
  }

  /* ---------- Presentation mode: full screen, arrow keys move between the sections ---------- */
  const present = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {}));
  document.getElementById('present').addEventListener('click', present);
  document.addEventListener('fullscreenchange', () => document.body.classList.toggle('presenting', document.fullscreenElement === root));
  const go = (i) => sections[Math.max(0, Math.min(sections.length - 1, i))].scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || lightbox.open || e.target.closest?.('input, summary')) return;
    if (e.key.toLowerCase() === 'f') present();
    else if (!document.body.classList.contains('presenting')) return;
    else if (['ArrowRight', 'PageDown'].includes(e.key)) go(current() + 1);
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) go(current() - 1);
    else return;
    e.preventDefault();
  });
})();
