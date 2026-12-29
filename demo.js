// The experiments on the page. The sky throws a ball, the meadow runs the same predator–prey model as the app (its
// default rates), the last one fires photons at two slits. Texts are in #demo-text, written by tools/build-pages.cjs.
(() => {
  const TEXT = JSON.parse(document.getElementById('demo-text').textContent);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const svg = (name, attrs, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const line = (points) => 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

  /**
   * One slider with its drawing. draw(value, width, height) puts the picture into the stage and returns
   * { why, seconds, frame(part) }; the picture plays from part 0 to 1 while it is on the screen.
   * Drawings are in real pixels, so their text keeps its size on every screen.
   */
  function experiment(id, unit, draw) {
    const stage = $(`${id}-stage`);
    const slider = $(`${id}-value`);
    const why = $(`${id}-why`);
    let run = null;
    let started = 0;
    let inView = false;
    let request = 0;
    const tick = (now) => {
      request = 0;
      if (!inView) return;
      const part = Math.min(1, Math.max(0, (now - started) / (run.seconds * 1000)));
      run.frame(part);
      if (part < 1) request = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(request);
      request = 0;
      if (reducedMotion) return run.frame(1);
      run.frame(0);
      started = performance.now();
      if (inView) request = requestAnimationFrame(tick);
    };
    const show = () => {
      const value = Number(slider.value);
      const { clientWidth: width, clientHeight: height } = stage;
      if (!width) return;
      stage.setAttribute('viewBox', `0 0 ${width} ${height}`);
      $(`${id}-output`).textContent = value + unit;
      slider.style.setProperty('--part', (value - slider.min) / (slider.max - slider.min));
      run = draw(value, width, height);
      // Not on every step of the slider: screen readers announce this text.
      if (why.textContent !== run.why) why.textContent = run.why;
      start();
    };
    slider.addEventListener('input', show);
    let size = '';
    new ResizeObserver(() => {
      const now = `${stage.clientWidth} ${stage.clientHeight}`;
      if (now !== size) show();
      size = now;
    }).observe(stage);
    new IntersectionObserver(
      ([entry]) => {
        const entered = entry.isIntersecting && !inView;
        inView = entry.isIntersecting;
        if (entered && run) start();
      },
      { threshold: 0.3 },
    ).observe(stage);
    return { stage, slider };
  }

  /* ---------- The sky: a ball thrown at an angle, no air ---------- */
  const V = 20; // m/s
  const G = 9.81; // m/s²
  const throws = []; // earlier angles, kept on the picture to compare
  let hand = [0, 0]; // where the ball starts, in the drawing
  const ball = experiment('ball', '°', (value, width, height) => {
    const LEFT = 34;
    const FLOOR = height - 40;
    // 42 m along the ground and 20.4 m up (a throw straight up) both fit.
    const PX = Math.min((width - LEFT - 16) / 42, (FLOOR - 14) / 20.4);
    hand = [LEFT, FLOOR];
    const flight = (degrees) => {
      const a = (degrees * Math.PI) / 180;
      const time = (2 * V * Math.sin(a)) / G;
      const at = (t) => [LEFT + V * Math.cos(a) * t * PX, FLOOR - (V * Math.sin(a) * t - (G * t * t) / 2) * PX];
      return { time, at, range: V * Math.cos(a) * time, height: (V * Math.sin(a)) ** 2 / (2 * G), path: line(Array.from({ length: 61 }, (_, i) => at((time * i) / 60))) };
    };
    const f = flight(value);
    const items = [];
    for (let m = 0; m <= 40; m += 10) {
      const x = LEFT + m * PX;
      items.push(svg('path', { class: 'tick', d: `M${x} ${FLOOR}v8` }), svg('text', { x, y: FLOOR + 28, 'text-anchor': 'middle' }, m === 40 ? `40 ${TEXT['unit.m']}` : m));
    }
    for (const old of throws) if (old !== value) items.push(svg('path', { class: 'ghost', d: flight(old).path }));
    items.push(svg('path', { class: 'path', d: f.path }));
    items.push(svg('path', { class: 'barrel', d: `M${LEFT} ${FLOOR}l${42 * Math.cos((value * Math.PI) / 180)} ${-42 * Math.sin((value * Math.PI) / 180)}` }), svg('circle', { class: 'wheel', cx: LEFT, cy: FLOOR - 4, r: 13 }));
    const dot = svg('circle', { class: 'ball', r: 11 });
    items.push(dot);
    $('ball-stage').replaceChildren(...items);
    $('ball-reading').textContent = fill(TEXT['physics.reading'], { range: f.range.toFixed(1), height: f.height.toFixed(1), time: f.time.toFixed(1) });
    return {
      why: value < 43 ? TEXT['physics.low'] : value > 47 ? TEXT['physics.high'] : TEXT['physics.best'],
      seconds: f.time / 1.6,
      frame(part) {
        const [x, y] = f.at(f.time * part);
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', y);
        if (part > 0 && part < 1) {
          const box = $('ball-stage').getBoundingClientRect();
          window.lookAt?.(box.x + x, box.y + y);
        }
      },
    };
  });
  const remember = (value) => {
    if (!throws.includes(value)) throws.push(value);
    if (throws.length > 4) throws.shift();
  };
  remember(Number(ball.slider.value));
  ball.slider.addEventListener('change', () => remember(Number(ball.slider.value)));
  // Aiming on the sky itself: the ball flies towards the pointer.
  const aim = (e) => {
    const box = ball.stage.getBoundingClientRect();
    const degrees = (Math.atan2(hand[1] - (e.clientY - box.y), Math.max(1, e.clientX - box.x - hand[0])) * 180) / Math.PI;
    ball.slider.value = Math.round(degrees);
    ball.slider.dispatchEvent(new Event('input'));
  };
  ball.stage.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    ball.stage.setPointerCapture(e.pointerId);
    aim(e);
  });
  ball.stage.addEventListener('pointermove', (e) => ball.stage.hasPointerCapture(e.pointerId) && aim(e));
  ball.stage.addEventListener('pointerup', () => ball.slider.dispatchEvent(new Event('change')));

  /* ---------- The meadow: rabbits x and foxes y (Lotka–Volterra), RK4 on ln x and ln y ---------- */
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

  // One drawing is ten animals. Places are fixed, so an animal stays where it is while others come and go.
  const TEN = 10;
  const places = (count, seed, scale) => {
    const seed0 = seed;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Halton points: scattered, but never in a heap.
    const halton = (i, base) => {
      let part = 1;
      let sum = 0;
      for (; i > 0; i = Math.floor(i / base)) sum += (part /= base) * (i % base);
      return sum;
    };
    return Array.from({ length: count }, (_, i) => {
      const y = 170 + 200 * halton(i + seed0, 3);
      return { x: 50 + 540 * halton(i + seed0, 2), y, s: scale * (0.45 + (y - 170) / 330), flip: random() < 0.5 ? -1 : 1 };
    });
  };
  const herd = $('herd');
  const animals = [...places(44, 11, 0.8).map((p) => ({ ...p, kind: 'rabbit' })), ...places(7, 5, 0.95).map((p) => ({ ...p, kind: 'fox' }))]
    .map((p) => ({ ...p, el: svg('g', { class: 'animal' }) }))
    .map((p) => (p.el.append(svg('use', { href: `#${p.kind}`, transform: `translate(${p.x.toFixed()} ${p.y.toFixed()}) scale(${(p.s * p.flip).toFixed(2)} ${p.s.toFixed(2)})` })), p));
  herd.append(...[...animals].sort((a, b) => a.y - b.y).map((p) => p.el));
  const kinds = { rabbit: animals.filter((a) => a.kind === 'rabbit'), fox: animals.filter((a) => a.kind === 'fox') };
  const graze = (kind, number) => kinds[kind].forEach((a, i) => a.el.classList.toggle('here', i < Math.ceil(Math.round(number) / TEN)));

  experiment('herd', '', (value, width, height) => {
    const LEFT = 44;
    const RIGHT = width - 10;
    const FLOOR = height - 34;
    const samples = populations(value);
    const end = samples.at(-1)[0];
    const span = end < YEARS - 0.01 ? Math.ceil(end) : YEARS;
    const top = Math.max(...samples.map((s) => Math.max(s[1], s[2])));
    const least = Math.min(...samples.map((s) => s[1]));
    const x = (t) => LEFT + (t / span) * (RIGHT - LEFT);
    const y = (n) => FLOOR - (n / top) * (FLOOR - 50);
    const items = [svg('path', { class: 'floor', d: `M${LEFT} ${FLOOR}H${RIGHT}` })];
    for (let t = 0; t <= span; t += span === YEARS ? 10 : 1) {
      items.push(svg('path', { class: 'tick', d: `M${x(t)} ${FLOOR}v6` }), svg('text', { x: x(t), y: FLOOR + 25, 'text-anchor': t === span ? 'end' : 'middle' }, t === span ? `${t} ${TEXT['biology.years']}` : t));
    }
    items.push(svg('text', { x: LEFT - 8, y: y(top) + 5, 'text-anchor': 'end' }, Math.round(top)), svg('text', { x: LEFT - 8, y: FLOOR + 5, 'text-anchor': 'end' }, 0));
    const curve = (index) => line(samples.map((s) => [x(s[0]), y(s[index])]));
    const seen = svg('rect', { x: 0, y: 0, width: 0, height });
    const clip = svg('clipPath', { id: 'herd-clip' });
    clip.append(seen);
    const curves = svg('g', { 'clip-path': 'url(#herd-clip)' });
    curves.append(svg('path', { class: 'prey', d: curve(1) }), svg('path', { class: 'predators', d: curve(2) }));
    const dots = [svg('circle', { class: 'prey-dot', r: 8 }), svg('circle', { class: 'predators-dot', r: 8 })];
    // The legend shows the line styles, so the curves do not differ by colour alone.
    const legend = [
      svg('path', { class: 'prey', d: `M${LEFT} 20h28` }),
      svg('text', { x: LEFT + 36, y: 25 }, TEXT['biology.prey']),
      svg('path', { class: 'predators', d: `M${LEFT + 160} 20h28` }),
      svg('text', { x: LEFT + 196, y: 25 }, TEXT['biology.predators']),
    ];
    $('herd-stage').replaceChildren(clip, ...items, curves, ...dots, ...legend);
    return {
      why: value === 0 ? fill(TEXT['biology.none'], { years: end.toFixed(1) }) : top / least < 4 ? TEXT['biology.calm'] : TEXT['biology.swing'],
      seconds: value === 0 ? 4 : 12,
      frame(part) {
        const s = samples[Math.round(part * (samples.length - 1))];
        seen.setAttribute('width', x(s[0]) + 1);
        dots.forEach((dot, i) => {
          dot.setAttribute('cx', x(s[0]));
          dot.setAttribute('cy', y(s[i + 1]));
        });
        graze('rabbit', s[1]);
        graze('fox', s[2]);
        $('herd-reading').textContent = fill(TEXT['biology.reading'], { year: s[0].toFixed(1), prey: Math.round(s[1]), predators: Math.round(s[2]) });
      },
    };
  });

  /* ---------- Two slits: every photon lands at a random place, but not every place is equally likely ---------- */
  const screen = $('photon-screen');
  const paint = screen.getContext('2d');
  const photons = [];
  const MOST = 4000;
  let waiting = 0;
  let photonRequest = 0;
  // Brightness at x from -1 to 1: the stripes of two slits under the wide hill of a single one.
  const brightness = (x) => Math.cos(Math.PI * 4.5 * x) ** 2 * (x ? Math.sin(Math.PI * 1.15 * x) / (Math.PI * 1.15 * x) : 1) ** 2;
  const photon = () => {
    for (;;) {
      const x = Math.random() * 2 - 1;
      if (Math.random() < brightness(x)) return [(x + 1) / 2, 0.04 + Math.random() * 0.92];
    }
  };
  const dot = ([x, y]) => {
    paint.beginPath();
    paint.arc(x * screen.width, y * screen.height, screen.dataset.dot, 0, 7);
    paint.fill();
  };
  const tell = () => {
    $('photon-reading').textContent = fill(TEXT['quantum.reading'], { n: photons.length });
    const why = !photons.length ? '' : TEXT[photons.length < 500 ? 'quantum.few' : 'quantum.many'];
    if ($('photon-why').textContent !== why) $('photon-why').textContent = why;
  };
  const add = (count) => {
    for (let i = 0; i < count && photons.length < MOST; i++) {
      photons.push(photon());
      dot(photons.at(-1));
    }
    tell();
  };
  const rain = () => {
    photonRequest = 0;
    const count = Math.min(waiting, 1 + Math.floor(waiting / 40));
    waiting -= count;
    add(count);
    if (waiting) photonRequest = requestAnimationFrame(rain);
  };
  const fire = (count) => {
    if (photons.length >= MOST) {
      photons.length = 0;
      paint.clearRect(0, 0, screen.width, screen.height);
    }
    if (reducedMotion) return add(count);
    waiting += count;
    photonRequest ||= requestAnimationFrame(rain);
  };
  new ResizeObserver(() => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    screen.width = screen.clientWidth * ratio;
    screen.height = screen.clientHeight * ratio;
    screen.dataset.dot = 1.7 * ratio;
    paint.fillStyle = '#ffd36e';
    photons.forEach(dot);
  }).observe(screen);
  tell();
  $('photon-fire').addEventListener('click', () => fire(200));
  screen.addEventListener('click', () => fire(200));
})();
