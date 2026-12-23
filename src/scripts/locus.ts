// The Home page's one picture: a stretch of genome drawn in ink. It starts as a tangled
// thread and scrolling unwinds it into a line that can be read: exons (2% of its length,
// to scale), regulatory elements, their loops to a promoter, and one changed base.
// Plain 2D canvas. Pauses off-screen; reduced motion gets the finished line as a still.

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const INK = '27,42,138';
const RED = '226,72,45';
const N = 2600;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

// Positions along the line, 0..1. Eight exons of 0.25% each: 2% of the length.
const EXON = 0.0025;
const EXONS = [0.15, 0.166, 0.19, 0.212, 0.644, 0.662, 0.69, 0.725];
const PROMOTER = 0.64;
const ELEMENTS = [0.06, 0.11, 0.29, 0.34, 0.41, 0.48, 0.55, 0.6, 0.79, 0.86, 0.92];
const LOOPS = [0.41, 0.48, 0.55, 0.86];
const DRIVER = 0.48;

// a loosely wound ball of thread, the same on every visit
const TANGLE = Array.from({ length: N }, (_, i) => {
  const t = (i / (N - 1)) * TAU;
  const th = 7 * t + 0.9 * Math.sin(3 * t);
  const ph = 11.3 * t + 1.3 * Math.sin(2 * t + 1);
  const r = 0.74 + 0.2 * Math.sin(5 * t + 0.6) + 0.06 * Math.sin(17 * t);
  return { x: r * Math.sin(th) * Math.cos(ph), y: r * Math.cos(th), z: r * Math.sin(th) * Math.sin(ph) };
});

export function initLocus(section: HTMLElement) {
  const canvas = section.querySelector('canvas') as HTMLCanvasElement;
  const stage = section.querySelector('[data-stage-host]') as HTMLElement;
  const counter = section.querySelector('[data-counter]') as HTMLElement | null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (REDUCED) section.classList.add('is-static');

  let W = 0, H = 0, dpr = 1;
  let rot = 0, rotV = 0, dragging = false, lastX = 0, px = 0.5, py = 0.5;
  let running = false, visible = false, raf = 0, t0 = 0, lastStage = -1;
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N);

  function size() {
    const box = canvas.parentElement as HTMLElement;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const margin = Math.max(24, W * 0.07);
    stage.style.setProperty('--m', margin + 'px');
    stage.style.setProperty('--line-y', lineY() + 'px');
  }
  const small = () => W < 760;
  const lineY = () => H * (small() ? 0.38 : 0.46);
  const lineX = (u: number) => { const m = Math.max(24, W * 0.07); return m + (W - 2 * m) * u; };

  function progress() {
    if (REDUCED) return 1;
    const b = section.getBoundingClientRect();
    const total = b.height - window.innerHeight;
    return total > 0 ? clamp(-b.top / total) : 1;
  }

  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const b = canvas.getBoundingClientRect();
    px = (e.clientX - b.left) / b.width; py = (e.clientY - b.top) / b.height;
    if (dragging) { rotV = (e.clientX - lastX) * 0.01; rot += rotV; lastX = e.clientX; }
  });
  const end = () => { dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function frame(now: number) {
    if (!t0) t0 = now;
    const t = now - t0;
    const p = progress();
    const unwind = ease(span(p, 0.06, 0.34));
    const exon = ease(span(p, 0.26, 0.38));
    const reg = ease(span(p, 0.44, 0.6));
    const drv = ease(span(p, 0.7, 0.8));

    const st = p < 0.22 ? 0 : p < 0.44 ? 1 : p < 0.69 ? 2 : 3;
    if (st !== lastStage) {
      lastStage = st;
      stage.dataset.stage = String(st);
      if (counter) counter.textContent = `${st + 1} / 4`;
    }

    if (!dragging) { rot += rotV; rotV *= 0.95; }
    const ay = (REDUCED ? 0 : t * 0.00022) + rot + (px - 0.5) * 0.5;
    const ax = 0.42 + (py - 0.5) * 0.3;
    const cy = Math.cos(ay), syn = Math.sin(ay), cx = Math.cos(ax), sxn = Math.sin(ax);
    const R = small() ? Math.min(W * 0.4, H * 0.22) : Math.min(W * 0.23, H * 0.37);
    const ox = small() ? W * 0.5 : W * 0.7;
    const oy = small() ? H * 0.36 : H * 0.53;
    const ly = lineY();

    for (let i = 0; i < N; i++) {
      const q = TANGLE[i];
      const x1 = q.x * cy + q.z * syn;
      const z1 = -q.x * syn + q.z * cy;
      const y2 = q.y * cx - z1 * sxn;
      const z2 = q.y * sxn + z1 * cx;
      const persp = 3.4 / (3.4 - z2);
      // each point leaves the tangle a little after the one before it, so it pays out like thread
      const u = i / (N - 1);
      const k = ease(clamp(unwind * 1.35 - u * 0.35));
      sx[i] = mix(ox + x1 * R * persp, lineX(u), k);
      sy[i] = mix(oy + y2 * R * persp, ly, k);
      sz[i] = z2 * (1 - k);
    }

    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    ctx!.lineCap = 'round';

    // the thread
    for (let i = 1; i < N; i++) {
      const depth = (sz[i] + 1) / 2;
      const a = mix(0.14 + 0.8 * depth * depth, 0.55, unwind);
      ctx!.strokeStyle = `rgba(${INK},${a.toFixed(3)})`;
      ctx!.lineWidth = mix(0.5 + 1.9 * depth, 1.3, unwind);
      ctx!.beginPath(); ctx!.moveTo(sx[i - 1], sy[i - 1]); ctx!.lineTo(sx[i], sy[i]); ctx!.stroke();
    }

    const at = (u: number) => Math.round(u * (N - 1));

    // exons: the coding 2%, as thick marks
    if (exon > 0.01) {
      ctx!.lineCap = 'butt';
      ctx!.strokeStyle = `rgba(${INK},${exon.toFixed(3)})`;
      ctx!.lineWidth = mix(2, small() ? 20 : 28, exon);
      for (const e of EXONS) {
        const a = at(e), b = Math.max(a + 1, at(e + EXON));
        ctx!.beginPath(); ctx!.moveTo(sx[a], sy[a]);
        for (let i = a + 1; i <= b; i++) ctx!.lineTo(sx[i], sy[i]);
        ctx!.stroke();
      }
    }

    // regulatory elements, the promoter, and the loops between them
    if (reg > 0.01) {
      const pxm = sx[at(PROMOTER)];
      ctx!.lineCap = 'round';
      for (const e of ELEMENTS) {
        const x = sx[at(e)];
        const isDriver = e === DRIVER && drv > 0.01;
        ctx!.strokeStyle = isDriver ? `rgba(${RED},1)` : `rgba(${INK},${(0.8 * reg).toFixed(3)})`;
        ctx!.lineWidth = 1.2;
        ctx!.beginPath(); ctx!.moveTo(x, ly - 6 * reg); ctx!.lineTo(x, ly + 6 * reg); ctx!.stroke();
      }
      // promoter: the bent arrow a genome browser draws at a gene's start
      ctx!.strokeStyle = `rgba(${INK},${reg.toFixed(3)})`;
      ctx!.lineWidth = 1.6;
      ctx!.beginPath(); ctx!.moveTo(pxm, ly); ctx!.lineTo(pxm, ly - 16); ctx!.lineTo(pxm + 13, ly - 16);
      ctx!.moveTo(pxm + 9, ly - 20); ctx!.lineTo(pxm + 13, ly - 16); ctx!.lineTo(pxm + 9, ly - 12); ctx!.stroke();

      for (const e of LOOPS) {
        const x = sx[at(e)];
        const d = Math.abs(pxm - x);
        const isDriver = e === DRIVER;
        const len = d * 1.35;
        ctx!.setLineDash([len, len]);
        ctx!.lineDashOffset = len * (1 - reg);
        ctx!.strokeStyle = isDriver && drv > 0.01 ? `rgba(${RED},${mix(0.75, 1, drv).toFixed(3)})` : `rgba(${INK},0.75)`;
        ctx!.lineWidth = isDriver ? mix(1.2, 2.4, drv) : 1.2;
        ctx!.beginPath(); ctx!.moveTo(x, ly - 9);
        ctx!.quadraticCurveTo((x + pxm) / 2, ly - 9 - d * 0.62, pxm, ly - 20);
        ctx!.stroke();
        ctx!.setLineDash([]);
      }
    }

    // the changed base
    if (drv > 0.01) {
      const x = sx[at(DRIVER)];
      const pulse = REDUCED ? 0 : (t % 2200) / 2200;
      ctx!.fillStyle = `rgba(${RED},${drv.toFixed(3)})`;
      ctx!.beginPath(); ctx!.arc(x, ly, 5.5 * drv, 0, TAU); ctx!.fill();
      if (!REDUCED) {
        ctx!.strokeStyle = `rgba(${RED},${((1 - pulse) * 0.6 * drv).toFixed(3)})`;
        ctx!.lineWidth = 1.2;
        ctx!.beginPath(); ctx!.arc(x, ly, 6 + pulse * 20, 0, TAU); ctx!.stroke();
      }
    }

    if (running) raf = requestAnimationFrame(frame);
  }

  const play = () => { if (!running && visible && !REDUCED && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  size();
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; visible ? play() : pause(); }), { rootMargin: '100px' }).observe(section);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  new ResizeObserver(() => { size(); if (REDUCED || !running) frame(performance.now()); }).observe(canvas.parentElement as HTMLElement);
  frame(performance.now());
}
