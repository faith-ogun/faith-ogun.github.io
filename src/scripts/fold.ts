// The Home page's centre object is one illustration of folded chromatin. This moves it:
// a gentle float, a tilt and roll when dragged (it springs back), and a zoom towards the
// gold grain as the visitor scrolls. The three leader lines follow their points on the
// picture. The points were measured on the 1254 px cut-out.

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

// the gold grain, as a fraction of the picture
const GX = 721 / 1254, GY = 598 / 1254;

export function initFold(section: HTMLElement) {
  const sticky = section.querySelector('.fold-sticky') as HTMLElement;
  const obj = section.querySelector('[data-obj]') as HTMLElement;
  const tilt = section.querySelector('[data-tilt]') as HTMLElement;
  const stageEl = section.querySelector('[data-stage-host]') as HTMLElement;
  const leaders = section.querySelector('[data-leaders]') as SVGSVGElement;
  if (REDUCED) section.classList.add('is-calm');

  let roll = 0, ry = 0, rx = 0, vRoll = 0, vRy = 0, vRx = 0;
  let dragging = false, lx = 0, ly = 0, touched = false;
  let running = false, visible = false, raf = 0, t0 = 0, lastStage = -1;

  obj.addEventListener('pointerdown', (e) => {
    dragging = true; lx = e.clientX; ly = e.clientY; obj.setPointerCapture(e.pointerId);
    obj.classList.add('is-dragging');
    if (!touched) { touched = true; section.classList.add('is-touched'); }
  });
  obj.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    roll = clamp(roll + dx * 0.045, -8, 8);
    ry = clamp(ry + dx * 0.11, -20, 20);
    rx = clamp(rx - dy * 0.08, -12, 12);
    lx = e.clientX; ly = e.clientY;
  });
  const end = () => { dragging = false; obj.classList.remove('is-dragging'); };
  obj.addEventListener('pointerup', end);
  obj.addEventListener('pointercancel', end);

  function progress() {
    const b = section.getBoundingClientRect();
    const total = b.height - window.innerHeight;
    return total > 0 ? clamp(-b.top / total) : 0;
  }

  function frame(now: number) {
    if (!t0) t0 = now;
    const t = now - t0;
    const W = sticky.clientWidth, H = sticky.clientHeight;
    const small = W < 900;
    const p = progress();
    const z1 = ease(span(p, 0.14, 0.46));
    const z2 = ease(span(p, 0.56, 0.86));
    const st = p < 0.28 ? 0 : p < 0.66 ? 1 : 2;
    if (st !== lastStage) { lastStage = st; stageEl.dataset.stage = String(st); }

    // released, it springs back to rest with a little overshoot
    if (!dragging) {
      vRoll = (vRoll + (0 - roll) * 0.035) * 0.86; roll += vRoll;
      vRy = (vRy + (0 - ry) * 0.035) * 0.86; ry += vRy;
      vRx = (vRx + (0 - rx) * 0.035) * 0.86; rx += vRx;
    }
    const free = 1 - z1;
    const sway = REDUCED ? 0 : Math.sin(t * 0.00055) * 1.3;
    const bob = REDUCED ? 0 : Math.sin(t * 0.0008) * 7;
    tilt.style.transform = `perspective(1500px) rotateY(${(ry * free).toFixed(2)}deg) rotateX(${(rx * free).toFixed(2)}deg) rotate(${((roll + sway) * free).toFixed(2)}deg) translateY(${(bob * free).toFixed(1)}px)`;

    // zoom about the gold grain, and carry the grain to where the close-up should sit
    const w = obj.offsetWidth, h = obj.offsetHeight;
    const gx = obj.offsetLeft + GX * w, gy = obj.offsetTop + GY * h;
    const tx = (small ? W * 0.5 : W * 0.66) - gx, ty = (small ? H * 0.27 : H * 0.5) - gy;
    const scale = 1 + (small ? 0.6 : 0.5) * z1 + (small ? 0.5 : 0.45) * z2;
    obj.style.transform = `translate(${(tx * z1).toFixed(1)}px, ${(ty * z1).toFixed(1)}px) scale(${scale.toFixed(3)})`;

    if (!small) {
      const sb = stageEl.getBoundingClientRect();
      leaders.setAttribute('viewBox', `0 0 ${W} ${H}`);
      (['enhancer', 'mutation', 'promoter'] as const).forEach((k) => {
        const pin = obj.querySelector(`[data-pin="${k}"]`) as HTMLElement;
        const line = leaders.querySelector(`[data-l="${k}"]`) as SVGPolylineElement;
        const lab = stageEl.querySelector(`[data-label="${k}"]`) as HTMLElement;
        const a = pin.getBoundingClientRect(), lb = lab.getBoundingClientRect();
        const ax = a.left - sb.left, ay = a.top - sb.top;
        const lx2 = lb.left - sb.left - 14, ly2 = lb.top - sb.top + 14;
        const elbow = Math.max(ax + 16, lx2 - 64);
        line.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${elbow.toFixed(1)},${ly2.toFixed(1)} ${lx2.toFixed(1)},${ly2.toFixed(1)}`);
        const keep = k === 'mutation' ? 1 : 1 - z1;
        line.style.opacity = String(keep.toFixed(2));
        lab.style.opacity = String(keep.toFixed(2));
        pin.style.opacity = String(keep.toFixed(2));
      });
    }
    if (running) raf = requestAnimationFrame(frame);
  }

  const play = () => { if (!running && visible && !document.hidden) { running = true; raf = requestAnimationFrame(frame); } };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; visible ? play() : pause(); }), { rootMargin: '100px' }).observe(section);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  window.addEventListener('resize', () => { if (!running) frame(performance.now()); });
  frame(performance.now());
  section.classList.add('is-live');
}
