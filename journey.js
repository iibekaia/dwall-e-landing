// The way down: the robot flies from scene to scene, and the ruler shows how big the things around it are.
// Every scene has data-scale (its size in metres) and usually a .spot, an empty box where the robot belongs.
(() => {
  const TEXT = JSON.parse(document.getElementById('demo-text').textContent);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fly = document.getElementById('fly');
  const ruler = document.getElementById('ruler');
  const mark = ruler.querySelector('b');
  const depth = document.getElementById('depth');
  const hint = document.getElementById('hint');
  const scenes = [...document.querySelectorAll('[data-scale]')];
  const railSpot = ruler.querySelector('.spot');
  const irises = [...fly.querySelectorAll('.iris')];
  const SIZE = 300; // width of .fly in styles.css

  /* ---------- Sizes: from a billion kilometres to a tenth of a nanometre ---------- */
  const UNITS = [[1e12, 'bkm'], [1e9, 'mkm'], [1e6, 'tkm'], [1e3, 'km'], [1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'um'], [1e-9, 'nm']];
  const sizeText = (metres, short) => {
    const rounded = Number(metres.toPrecision(1));
    const [unit, name] = UNITS.find(([u]) => rounded >= u * 0.999) ?? UNITS.at(-1);
    return `${Number((rounded / unit).toPrecision(1))} ${(short && TEXT[`scale.${name}.short`]) || TEXT[`scale.${name}`]}`;
  };

  /* ---------- The robot ---------- */
  let at = null; // x, y of its middle and its width, in the window
  let last = 0;
  let request = 0;
  const visible = (el) => el && el.offsetParent !== null && el.offsetWidth > 0;
  const middleOf = (el) => {
    const box = el.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width };
  };
  function frame(now) {
    request = 0;
    hint.classList.toggle('gone', window.scrollY > 40);
    const middle = window.innerHeight / 2;
    const tops = scenes.map((s) => s.getBoundingClientRect().top);
    const i = Math.max(0, tops.findLastIndex((top) => top <= middle));
    const scene = scenes[i];

    // The size changes evenly between two scenes: by powers of ten, not by metres.
    const next = scenes[i + 1];
    const part = next ? Math.min(1, Math.max(0, (middle - tops[i]) / (tops[i + 1] - tops[i]))) : 0;
    // A scene keeps its own size until it has filled the window.
    const rest = next ? Math.min(0.8, (window.innerHeight * 0.55) / (tops[i + 1] - tops[i])) : 0;
    const shrink = Math.max(0, (part - rest) / (1 - rest));
    const power = (s) => Math.log10(Number(s.dataset.scale));
    const size = 10 ** (power(scene) + (next ? (power(next) - power(scene)) * shrink : 0));
    const label = sizeText(size);
    if (mark.textContent !== label) {
      mark.textContent = label;
      depth.textContent = sizeText(size, true); // the narrow top bar of phones
    }
    ruler.style.setProperty('--way', Math.min(1, (i + part) / (scenes.length - 1)));

    let spot = scene.querySelector('.spot');
    if (!visible(spot)) spot = getComputedStyle(ruler).display === 'none' ? null : railSpot;
    fly.classList.toggle('away', !spot);
    fly.classList.toggle('landed', Boolean(spot?.classList.contains('core')));
    fly.classList.toggle('small', spot === railSpot);
    let moving = false;
    if (spot) {
      const to = middleOf(spot);
      if (!at) at = reducedMotion ? to : { x: to.x, y: -SIZE, w: to.w };
      const k = reducedMotion ? 1 : 1 - Math.exp((-Math.min(50, now - last) / 1000) * 5);
      for (const key of ['x', 'y', 'w']) {
        const left = to[key] - at[key];
        if (Math.abs(left) < 0.4) at[key] = to[key];
        else {
          at[key] += left * k;
          moving = true;
        }
      }
      fly.style.transform = `translate(${at.x - SIZE / 2}px, ${at.y - SIZE / 2}px) scale(${at.w / SIZE})`;
    }
    last = now;
    if (moving) request = requestAnimationFrame(frame);
  }
  const wake = () => {
    if (request) return;
    last = performance.now() - 16;
    request = requestAnimationFrame(frame);
  };
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  new ResizeObserver(wake).observe(document.body);
  wake();

  /* ---------- The ruler is also the scroll bar: drag its label, or press anywhere on it ---------- */
  const START = 120; // where the label can stand: from 120px below the top of the ruler to 40px above its end (styles.css)
  const END = 40;
  let grip = 0; // from the pointer to the middle of the label
  const scrollToPointer = (y, behavior) => {
    const box = ruler.getBoundingClientRect();
    const length = box.height - START - END;
    const place = y + grip - box.top - START;
    const way = Math.min(1, Math.max(0, place / length)) * (scenes.length - 1);
    const i = Math.min(scenes.length - 2, Math.floor(way));
    const top = (s) => s.getBoundingClientRect().top + window.scrollY;
    const target = top(scenes[i]) + (way - i) * (top(scenes[i + 1]) - top(scenes[i])) - window.innerHeight / 2;
    // The last bit of the ruler leads from the atom to the end of the page.
    const after = Math.min(1, Math.max(0, (place - length) / END));
    const bottom = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: target + (bottom - target) * after, behavior });
  };
  ruler.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    ruler.setPointerCapture(e.pointerId);
    ruler.classList.add('held');
    const label = middleOf(mark);
    grip = mark.contains(e.target) ? label.y - e.clientY : 0;
    if (e.target !== mark) scrollToPointer(e.clientY, reducedMotion ? 'instant' : 'smooth');
  });
  ruler.addEventListener('pointermove', (e) => {
    if (ruler.classList.contains('held')) scrollToPointer(e.clientY, 'instant');
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) ruler.addEventListener(end, () => ruler.classList.remove('held'));

  /* ---------- Its eyes follow the pointer, or the thing that moves in a scene (demo.js) ---------- */
  window.lookAt = (x, y) => {
    if (!at) return;
    const dx = x - at.x;
    const dy = y - (at.y - at.w * 0.16);
    const far = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, far / 200);
    for (const iris of irises) iris.setAttribute('transform', `translate(${((dx / far) * 13 * k).toFixed(1)} ${((dy / far) * 11 * k).toFixed(1)})`);
  };
  addEventListener('pointermove', (e) => window.lookAt(e.clientX, e.clientY), { passive: true });
})();
