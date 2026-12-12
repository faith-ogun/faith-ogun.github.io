// Onkydra page motion: the mark drawn as a live field of dots, and a scroll-driven
// picture of the method (scattered studies -> one atlas -> one lane per cell type).
// Plain 2D canvas, no libraries. Every loop pauses off-screen, and
// prefers-reduced-motion gets a single still frame.

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// small seeded random so layouts are the same on every visit
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r: () => number) {
  const u = Math.max(1e-6, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
}

function sizeCanvas(canvas: HTMLCanvasElement) {
  const box = canvas.parentElement as HTMLElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = box.clientWidth;
  const H = box.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  return { W, H, dpr };
}

function whenVisible(el: Element, onChange: (visible: boolean) => void) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => onChange(e.isIntersecting)), { rootMargin: '120px' });
  io.observe(el);
}

/* ------------------------------------------------------------------ */
/* 1. The mark as dots                                                 */
/* ------------------------------------------------------------------ */

type MarkDot = { bx: number; by: number; bz: number; x: number; y: number; vx: number; vy: number; ph: number; delay: number };

function sampleMark(img: HTMLImageElement, target: number) {
  const H = 180;
  const W = Math.round((img.naturalWidth * H) / img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  let opaque = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 140) opaque++;
  const step = Math.max(1, Math.sqrt((opaque * 0.866) / target));
  const s = 2 / Math.max(W, H);
  const pts: { x: number; y: number }[] = [];
  let row = 0;
  for (let y = 0; y < H; y += step * 0.866, row++) {
    for (let x = (row % 2) * step * 0.5; x < W; x += step) {
      if (d[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 140) pts.push({ x: (x - W / 2) * s, y: (y - H / 2) * s });
    }
  }
  return pts;
}

export function initDotMark(canvas: HTMLCanvasElement) {
  const src = canvas.dataset.src!;
  const rgb = canvas.dataset.rgb || '6,0,249';
  const count = Number(canvas.dataset.count || 1700);
  const holder = canvas.closest('[data-mark]') as HTMLElement | null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = new Image();
  img.src = src;
  img.onload = () => {
    const pts = sampleMark(img, count);
    const r = rng(7);
    let { W, H, dpr } = sizeCanvas(canvas);
    let scale = Math.min(W, H) * 0.46;

    // a front face and a sparser back face, so a spin shows thickness
    const dots: MarkDot[] = [];
    for (const p of pts) {
      dots.push({ bx: p.x, by: p.y, bz: 0.06, x: r() * W, y: r() * H, vx: 0, vy: 0, ph: r() * TAU, delay: r() * 700 });
      if (r() < 0.45) dots.push({ bx: p.x, by: p.y, bz: -0.06, x: r() * W, y: r() * H, vx: 0, vy: 0, ph: r() * TAU, delay: 200 + r() * 700 });
    }

    let mx = -9999, my = -9999, hovering = false;
    let rotY = 0, rotV = 0, dragging = false, lastX = 0, interacted = false;
    let start = 0, running = false, visible = false, raf = 0;

    const toLocal = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    canvas.addEventListener('pointermove', (e) => {
      const p = toLocal(e);
      mx = p.x; my = p.y; hovering = true;
      if (dragging) {
        rotV = (e.clientX - lastX) * 0.012;
        rotY += rotV;
        lastX = e.clientX;
      }
    });
    canvas.addEventListener('pointerleave', () => { hovering = false; mx = my = -9999; });
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-dragging');
      if (!interacted) { interacted = true; holder?.classList.add('is-touched'); }
    });
    const endDrag = () => { dragging = false; canvas.classList.remove('is-dragging'); };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const frame = (now: number) => {
      if (!start) start = now;
      const t = now - start;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (!dragging) {
        rotY += rotV;
        rotV *= 0.94;
        // settle back to the nearest full turn so the mark ends up readable
        const home = Math.round(rotY / TAU) * TAU;
        if (Math.abs(rotV) < 0.004) rotY += (home - rotY) * 0.035;
      }
      const ay = rotY + (REDUCED ? 0 : Math.sin(t * 0.00042) * 0.32);
      const ax = (hovering ? (my / H - 0.5) * -0.35 : 0) + (REDUCED ? 0 : Math.sin(t * 0.00031) * 0.07);
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      const R = Math.min(W, H) * 0.16;

      for (const d of dots) {
        // rotate about Y, then X, then perspective
        const x1 = d.bx * cy + d.bz * sy;
        const z1 = -d.bx * sy + d.bz * cy;
        const y2 = d.by * cx - z1 * sx;
        const z2 = d.by * sx + z1 * cx;
        const persp = 3.2 / (3.2 - z2);
        const tx = W / 2 + x1 * scale * persp;
        const ty = H / 2 + y2 * scale * persp;

        if (REDUCED) { d.x = tx; d.y = ty; }
        else if (t > d.delay) {
          d.vx += (tx - d.x) * 0.055;
          d.vy += (ty - d.y) * 0.055;
          const dx = d.x - mx, dy = d.y - my, dd = dx * dx + dy * dy;
          if (dd < R * R && dd > 0.01) {
            const dist = Math.sqrt(dd), f = (1 - dist / R) * 2.6;
            d.vx += (dx / dist) * f;
            d.vy += (dy / dist) * f;
          }
          d.vx *= 0.8; d.vy *= 0.8;
          d.x += d.vx; d.y += d.vy;
        }

        const facing = z2 >= 0 ? 1 : 0.42;
        const twinkle = REDUCED ? 1 : 0.72 + 0.28 * Math.sin(t * 0.0021 + d.ph + d.by * 3);
        const a = clamp(facing * twinkle, 0.12, 1);
        const size = 2.1 * persp;
        ctx.fillStyle = `rgba(${rgb},${a.toFixed(2)})`;
        ctx.fillRect(d.x - size / 2, d.y - size / 2, size, size);
      }
      if (running) raf = requestAnimationFrame(frame);
    };

    const play = () => { if (!running && visible && !REDUCED && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } };
    const pause = () => { running = false; cancelAnimationFrame(raf); };
    whenVisible(canvas, (v) => { visible = v; v ? play() : pause(); });
    document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
    new ResizeObserver(() => {
      ({ W, H, dpr } = sizeCanvas(canvas));
      scale = Math.min(W, H) * 0.46;
      if (REDUCED || !running) frame(performance.now());
    }).observe(canvas.parentElement as HTMLElement);

    holder?.classList.add('is-live');
    if (REDUCED) frame(performance.now());
  };
}

/* ------------------------------------------------------------------ */
/* 2. The method, driven by scroll                                     */
/* ------------------------------------------------------------------ */

const LANES = ['Luminal', 'Basal', 'Fibroblast', 'Endothelial', 'T cell'];
type AtlasDot = {
  study: number; type: number; delay: number; ph: number;
  ax: number; ay: number; bx: number; by: number; cx: number; cy: number;
  x: number; y: number; vx: number; vy: number;
  hot: number; // 0..1, how blue it is drawn
};

export function initAtlas(section: HTMLElement) {
  const canvas = section.querySelector('canvas') as HTMLCanvasElement;
  const steps = [...section.querySelectorAll<HTMLElement>('[data-step]')];
  const caption = section.querySelector<HTMLElement>('[data-caption]');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (REDUCED) section.classList.add('is-static');

  let { W, H, dpr } = sizeCanvas(canvas);
  let dots: AtlasDot[] = [];
  let laneTop = 0, laneH = 0, labelW = 0;
  let hlLane = 0, hlTarget = 0;
  let mx = -9999, my = -9999;
  let running = false, visible = false, raf = 0, t0 = 0;

  // studies of different sizes, each a partial view
  const STUDIES = [
    { f: 0.22, x: 0.18, y: 0.34 }, { f: 0.18, x: 0.47, y: 0.22 }, { f: 0.15, x: 0.76, y: 0.36 },
    { f: 0.13, x: 0.3, y: 0.72 }, { f: 0.12, x: 0.6, y: 0.66 }, { f: 0.11, x: 0.88, y: 0.74 }, { f: 0.09, x: 0.06, y: 0.8 },
  ];

  function build() {
    const r = rng(42);
    const small = W < 700;
    const N = small ? 950 : 1600;
    const unit = Math.min(W, H);
    // stage C geometry: five lanes, labels on the left
    labelW = small ? 0 : Math.min(150, W * 0.16);
    laneTop = H * (small ? 0.1 : 0.08);
    laneH = (H * (small ? 0.84 : 0.86)) / LANES.length;
    const gap = small ? 3.2 : 3.6;
    const x0 = labelW + 18, x1 = W - 10;
    const peaks = LANES.map((_, li) => {
      const pr = rng(100 + li);
      const n = small ? 9 : 14;
      return Array.from({ length: n }, (_, j) => {
        const x = mix(x0 + 14, x1 - 14, (j + 0.2 + pr() * 0.6) / n);
        let h = 0.2 + pr() * 0.8;
        if (small && x < 120) h = Math.min(h, 0.32);
        return { x, h, fill: 0 };
      });
    });
    const peakCap = (h: number) => Math.max(2, Math.floor((h * laneH * 0.68) / gap)) * 2;

    // stage B: one atlas, cell types as neighbourhoods within it
    const bcx = W / 2, bcy = H / 2, bR = unit * 0.3;

    dots = [];
    let acc = 0;
    const studyOf = (u: number) => {
      acc = 0;
      for (let i = 0; i < STUDIES.length; i++) { acc += STUDIES[i].f; if (u <= acc) return i; }
      return STUDIES.length - 1;
    };
    for (let i = 0; i < N; i++) {
      const study = studyOf(r());
      const type = i % LANES.length;
      const S = STUDIES[study];
      const sr = Math.sqrt(S.f) * unit * 0.3;
      const ax = S.x * W + gauss(r) * sr * 0.42;
      const ay = S.y * H + gauss(r) * sr * 0.42;
      const ang = (type / LANES.length) * TAU - Math.PI / 2;
      const bx = bcx + Math.cos(ang) * bR * 0.62 + gauss(r) * bR * 0.14;
      const by = bcy + Math.sin(ang) * bR * 0.62 * 0.78 + gauss(r) * bR * 0.11;

      // stage C: a bar of dots at a peak, or the lane's baseline
      const base = laneTop + (type + 0.86) * laneH;
      let cx = mix(x0, x1, r()), cy = base;
      const lanePeaks = peaks[type];
      if (r() < 0.7) {
        const pk = lanePeaks[Math.floor(r() * lanePeaks.length)];
        const k = pk.fill;
        if (k < peakCap(pk.h)) {
          pk.fill++;
          cx = pk.x + (k % 2) * gap;
          cy = base - (Math.floor(k / 2) + 1) * gap;
        }
      }
      dots.push({ study, type, delay: r() * 0.35, ph: r() * TAU, ax, ay, bx, by, cx, cy, x: ax, y: ay, vx: 0, vy: 0, hot: 0 });
    }
  }

  function progress() {
    const b = section.getBoundingClientRect();
    const span = b.height - window.innerHeight;
    return span > 0 ? clamp(-b.top / span) : 1;
  }

  canvas.addEventListener('pointermove', (e) => {
    const b = canvas.getBoundingClientRect();
    mx = e.clientX - b.left; my = e.clientY - b.top;
    const lane = Math.floor((my - laneTop) / laneH);
    if (lane >= 0 && lane < LANES.length) hlTarget = lane;
  });
  canvas.addEventListener('pointerleave', () => { mx = my = -9999; });

  const frame = (now: number) => {
    if (!t0) t0 = now;
    const t = now - t0;
    const p = REDUCED ? 1 : progress();
    const q1 = clamp((p - 0.1) / 0.32);   // studies -> atlas
    const q2 = clamp((p - 0.52) / 0.32);  // atlas -> lanes
    const stage = p < 0.36 ? 0 : p < 0.72 ? 1 : 2;
    steps.forEach((s, i) => s.classList.toggle('is-active', i === stage));
    caption?.classList.toggle('is-shown', p > 0.8);

    hlLane = REDUCED ? hlTarget : hlLane + (hlTarget - hlLane) * 0.2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // lane guides and labels fade in with stage C
    if (q2 > 0.02) {
      for (let i = 0; i < LANES.length; i++) {
        const base = laneTop + (i + 0.86) * laneH;
        const on = Math.abs(hlLane - i) < 0.5;
        ctx.globalAlpha = q2 * (on ? 0.9 : 0.35);
        ctx.fillStyle = on ? '#0600f9' : '#94a3b8';
        ctx.fillRect(labelW + 18, base + 3, W - labelW - 28, 1);
        ctx.globalAlpha = q2 * (on ? 1 : 0.8);
        ctx.fillStyle = on ? '#0600f9' : '#5b6070';
        ctx.font = `${on ? 600 : 500} 15px 'JetBrains Mono', monospace`;
        ctx.textBaseline = 'alphabetic';
        if (labelW > 0) ctx.fillText(LANES[i], 0, base);
        else ctx.fillText(LANES[i], 18, base - laneH * 0.55);
      }
      ctx.globalAlpha = 1;
    }

    const e1 = (d: AtlasDot) => ease(clamp((q1 - d.delay) / 0.65));
    const e2 = (d: AtlasDot) => ease(clamp((q2 - d.delay) / 0.65));
    const R = Math.min(W, H) * 0.12;
    for (const d of dots) {
      const u1 = e1(d), u2 = e2(d);
      const drift = REDUCED ? 0 : (1 - u2) * 3;
      const sx = d.ax + Math.sin(t * 0.0009 + d.study * 1.7) * 6 + Math.cos(t * 0.0013 + d.ph) * drift;
      const sy = d.ay + Math.cos(t * 0.0008 + d.study * 2.1) * 5 + Math.sin(t * 0.0011 + d.ph) * drift;
      const tx = mix(mix(sx, d.bx + Math.cos(t * 0.0012 + d.ph) * drift, u1), d.cx, u2);
      const ty = mix(mix(sy, d.by + Math.sin(t * 0.0012 + d.ph) * drift, u1), d.cy, u2);

      if (REDUCED) { d.x = tx; d.y = ty; }
      else {
        d.vx += (tx - d.x) * 0.09;
        d.vy += (ty - d.y) * 0.09;
        const dx = d.x - mx, dy = d.y - my, dd = dx * dx + dy * dy;
        if (dd < R * R && dd > 0.01) {
          const dist = Math.sqrt(dd), f = (1 - dist / R) * 2.2;
          d.vx += (dx / dist) * f;
          d.vy += (dy / dist) * f;
        }
        d.vx *= 0.76; d.vy *= 0.76;
        d.x += d.vx; d.y += d.vy;
      }

      // colour: studies alternate blue/grey; the atlas is one grey; the lit lane is blue
      const studyBlue = d.study % 3 === 0 ? 1 : 0;
      const laneBlue = Math.abs(hlLane - d.type) < 0.5 ? 1 : 0;
      const hot = mix(mix(studyBlue, 0, u1), laneBlue, u2);
      d.hot = REDUCED ? hot : d.hot + (hot - d.hot) * 0.15;
      const a = mix(0.42, 1, d.hot);
      ctx.fillStyle = d.hot > 0.5 ? `rgba(6,0,249,${a.toFixed(2)})` : `rgba(14,15,35,${(0.3 + d.hot * 0.4).toFixed(2)})`;
      const s = 2.4;
      ctx.fillRect(d.x - s / 2, d.y - s / 2, s, s);
    }
    if (running) raf = requestAnimationFrame(frame);
  };

  const play = () => { if (!running && visible && !REDUCED && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  build();
  whenVisible(section, (v) => { visible = v; v ? play() : pause(); });
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  new ResizeObserver(() => {
    ({ W, H, dpr } = sizeCanvas(canvas));
    build();
    if (REDUCED || !running) frame(performance.now());
  }).observe(canvas.parentElement as HTMLElement);
  if (REDUCED) frame(performance.now());
}
