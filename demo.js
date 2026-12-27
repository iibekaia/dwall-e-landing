// The small experiment on the page: change one value, watch the result, read why. Physics throws a ball, biology runs
// the same predator–prey model as the app (its default rates). Texts are in #demo-text, written by tools/build-pages.cjs.
(() => {
  const TEXT = JSON.parse(document.getElementById('demo-text').textContent);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const root = $('demo');
  const stage = $('demo-stage');
  const slider = $('demo-value');
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const svg = (name, attrs, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const line = (points) => 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

  // Plot area inside the 640 × 340 drawing.
  const LEFT = 48;
  const RIGHT = 616;
  const FLOOR = 296;
  const TOP = 28;

  /* ---------- Physics: a ball thrown at an angle, no air ---------- */
  const V = 20; // m/s
  const G = 9.81; // m/s²
  const PX = (RIGHT - LEFT) / 43; // pixels per metre: the longest throw is 40.8 m
  const throws = []; // earlier angles, kept on the picture to compare
  const flight = (degrees) => {
    const a = (degrees * Math.PI) / 180;
    const time = (2 * V * Math.sin(a)) / G;
    const at = (t) => [LEFT + V * Math.cos(a) * t * PX, FLOOR - (V * Math.sin(a) * t - (G * t * t) / 2) * PX];
    return {
      time,
      at,
      range: V * Math.cos(a) * time,
      height: (V * Math.sin(a)) ** 2 / (2 * G),
      path: line(Array.from({ length: 61 }, (_, i) => at((time * i) / 60))),
    };
  };
  const physics = {
    min: 10,
    max: 80,
    value: 30,
    unit: '°',
    link: 'https://physics.dwall-e.ge/sim/projectile-motion',
    remember(value) {
      if (!throws.includes(value)) throws.push(value);
      if (throws.length > 4) throws.shift();
    },
    draw(value) {
      const f = flight(value);
      const items = [];
      for (let m = 0; m <= 40; m += 10) {
        const x = LEFT + m * PX;
        items.push(svg('path', { class: 'tick', d: `M${x} ${FLOOR}v6` }), svg('text', { class: 'axis', x, y: FLOOR + 24, 'text-anchor': 'middle' }, m === 40 ? `40 ${TEXT['unit.m']}` : m));
      }
      items.push(svg('path', { class: 'floor', d: `M${LEFT - 16} ${FLOOR}H${RIGHT}` }));
      for (const old of throws) if (old !== value) items.push(svg('path', { class: 'ghost', d: flight(old).path }));
      items.push(svg('path', { class: 'path', d: f.path }));
      const ball = svg('circle', { class: 'ball', r: 10 });
      items.push(ball);
      stage.replaceChildren(...items);

      $('demo-reading').textContent = fill(TEXT['physics.reading'], { range: f.range.toFixed(1), height: f.height.toFixed(1), time: f.time.toFixed(1) });
      return {
        why: value < 43 ? TEXT['physics.low'] : value > 47 ? TEXT['physics.high'] : TEXT['physics.best'],
        seconds: f.time / 1.6,
        frame(part) {
          const [x, y] = f.at(f.time * part);
          ball.setAttribute('cx', x);
          ball.setAttribute('cy', y);
        },
      };
    },
  };

  /* ---------- Biology: rabbits x and foxes y (Lotka–Volterra), RK4 on ln x and ln y ---------- */
  const RATES = { growth: 1, catching: 0.05, raised: 0.2 * 0.05, death: 0.8 }; // 1/year, as in the app
  const RABBITS = 120;
  const YEARS = 30;
  const LIMIT = 5000; // the app stops the run here too
  function populations(foxes) {
    const STEP = 0.01;
    const rate = ([x, y]) => [RATES.growth - RATES.catching * Math.exp(y), RATES.raised * Math.exp(x) - RATES.death];
    const move = (s, k, h) => [s[0] + k[0] * h, s[1] + k[1] * h];
    let s = [Math.log(RABBITS), foxes ? Math.log(foxes) : -Infinity];
    const samples = [[0, RABBITS, foxes]];
    const steps = YEARS / STEP;
    for (let i = 1; i <= steps; i++) {
      const k1 = rate(s);
      const k2 = rate(move(s, k1, STEP / 2));
      const k3 = rate(move(s, k2, STEP / 2));
      const k4 = rate(move(s, k3, STEP));
      s = [0, 1].map((j) => s[j] + ((k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]) * STEP) / 6);
      const prey = Math.exp(s[0]);
      if (i % 5 === 0 || prey >= LIMIT) samples.push([i * STEP, prey, Math.exp(s[1])]);
      if (prey >= LIMIT) break;
    }
    return samples;
  }
  const biology = {
    min: 0,
    max: 60,
    value: 10,
    unit: '',
    link: 'https://biology.dwall-e.ge/sim/predator-prey',
    remember() {},
    draw(value) {
      const samples = populations(value);
      const end = samples.at(-1)[0];
      const span = end < YEARS - 0.01 ? Math.ceil(end) : YEARS;
      const top = Math.max(...samples.map((s) => Math.max(s[1], s[2])));
      const least = Math.min(...samples.map((s) => s[1]));
      const x = (t) => LEFT + (t / span) * (RIGHT - LEFT);
      const y = (n) => FLOOR - (n / top) * (FLOOR - TOP - 34);
      const items = [svg('path', { class: 'floor', d: `M${LEFT} ${FLOOR}H${RIGHT}` })];
      const every = span === YEARS ? 10 : 1;
      for (let t = 0; t <= span; t += every) {
        items.push(svg('path', { class: 'tick', d: `M${x(t)} ${FLOOR}v6` }), svg('text', { class: 'axis', x: x(t), y: FLOOR + 24, 'text-anchor': t === span ? 'end' : 'middle' }, t === span ? `${t} ${TEXT['biology.years']}` : t));
      }
      items.push(svg('text', { class: 'axis', x: LEFT - 8, y: y(top) + 5, 'text-anchor': 'end' }, Math.round(top)), svg('text', { class: 'axis', x: LEFT - 8, y: FLOOR + 5, 'text-anchor': 'end' }, 0));
      const curve = (index) => line(samples.map((s) => [x(s[0]), y(s[index])]));
      const window_ = svg('rect', { x: 0, y: 0, width: 0, height: 340 });
      const clip = svg('clipPath', { id: 'demo-clip' });
      clip.append(window_);
      const curves = svg('g', { 'clip-path': 'url(#demo-clip)' });
      curves.append(svg('path', { class: 'prey-area', d: `${curve(1)}L${x(end)} ${FLOOR}L${LEFT} ${FLOOR}Z` }), svg('path', { class: 'prey', d: curve(1) }), svg('path', { class: 'predators', d: curve(2) }));
      const dots = [svg('circle', { class: 'prey-dot', r: 7 }), svg('circle', { class: 'predators-dot', r: 7 })];
      // The legend shows the line styles, so the curves do not differ by colour alone.
      const legend = [
        svg('path', { class: 'prey', d: `M${LEFT} 20h28` }),
        svg('text', { class: 'legend', x: LEFT + 36, y: 25 }, TEXT['biology.prey']),
        svg('path', { class: 'predators', d: `M${LEFT + 170} 20h28` }),
        svg('text', { class: 'legend', x: LEFT + 206, y: 25 }, TEXT['biology.predators']),
      ];
      stage.replaceChildren(clip, ...items, curves, ...dots, ...legend);
      return {
        why: value === 0 ? fill(TEXT['biology.none'], { years: end.toFixed(1) }) : top / least < 4 ? TEXT['biology.calm'] : TEXT['biology.swing'],
        seconds: value === 0 ? 3 : 7,
        frame(part) {
          const s = samples[Math.round(part * (samples.length - 1))];
          window_.setAttribute('width', x(s[0]));
          dots.forEach((dot, i) => {
            dot.setAttribute('cx', x(s[0]));
            dot.setAttribute('cy', y(s[i + 1]));
          });
          $('demo-reading').textContent = fill(TEXT['biology.reading'], { year: s[0].toFixed(1), prey: Math.round(s[1]), predators: Math.round(s[2]) });
        },
      };
    },
  };

  /* ---------- Running ---------- */
  const DEMOS = { physics, biology };
  let id = 'physics';
  let run = null;
  let started = 0;
  let inView = false;
  let request = 0;

  function tick(now) {
    request = 0;
    if (!inView) return;
    const part = Math.min(1, (now - started) / (run.seconds * 1000));
    run.frame(part);
    if (part < 1) request = requestAnimationFrame(tick);
  }
  function start() {
    cancelAnimationFrame(request);
    request = 0;
    if (reducedMotion) return run.frame(1);
    run.frame(0);
    started = performance.now();
    if (inView) request = requestAnimationFrame(tick);
  }
  function show() {
    const value = Number(slider.value);
    DEMOS[id].value = value;
    $('demo-output').textContent = value + DEMOS[id].unit;
    slider.style.setProperty('--part', (value - slider.min) / (slider.max - slider.min));
    run = DEMOS[id].draw(value);
    // Not on every step of the slider: screen readers announce this text.
    if ($('demo-why').textContent !== run.why) $('demo-why').textContent = run.why;
    start();
  }
  function choose(next) {
    id = next;
    const demo = DEMOS[id];
    root.classList.toggle('physics', id === 'physics');
    root.classList.toggle('biology', id === 'biology');
    root.querySelectorAll('[data-demo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.demo === id)));
    slider.min = demo.min;
    slider.max = demo.max;
    slider.value = demo.value;
    $('demo-label').textContent = TEXT[`${id}.label`];
    $('demo-note').textContent = TEXT[`${id}.note`];
    $('demo-open').textContent = TEXT[`${id}.open`];
    $('demo-open').href = demo.link;
    stage.setAttribute('aria-label', TEXT[`${id}.alt`]);
    show();
  }
  root.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.demo)));
  slider.addEventListener('input', show);
  slider.addEventListener('change', () => DEMOS[id].remember(Number(slider.value)));

  choose('physics');
  physics.remember(physics.value);
  new IntersectionObserver(
    ([entry]) => {
      const entered = entry.isIntersecting && !inView;
      inView = entry.isIntersecting;
      if (entered) start();
    },
    { threshold: 0.3 },
  ).observe(stage);
})();
