// The Home page's centre object: folded chromatin, as a 3D model that turns when dragged
// and eases back to its front view. The model and its artwork are in
// /assets/home/chromatin/ (built from the illustration, so at rest it is that picture).
// This file places it, floats it gently, zooms towards the gold grain on scroll, and
// keeps the three leader lines on their points. If WebGL 2 or the files are missing,
// the still picture stays and the lines use its measured points.

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// the gold grain, and the three label points, as fractions of the still picture (1254 px cut-out)
const GX = 721 / 1254, GY = 598 / 1254;
const STILL = { enhancer: [887 / 1254, 554 / 1254], mutation: [GX, GY], promoter: [800 / 1254, 739 / 1254] } as const;
type Key = keyof typeof STILL;

export async function initFold(section: HTMLElement) {
  const sticky = section.querySelector('.fold-sticky') as HTMLElement;
  const obj = section.querySelector('[data-obj]') as HTMLElement;
  const tilt = section.querySelector('[data-tilt]') as HTMLElement;
  const still = tilt.querySelector('img') as HTMLImageElement;
  const glHost = section.querySelector('[data-gl]') as HTMLElement;
  const stageEl = section.querySelector('[data-stage-host]') as HTMLElement;
  const leaders = section.querySelector('[data-leaders]') as SVGSVGElement;

  let view: any = null, live = false;
  let running = false, visible = false, raf = 0, t0 = 0, lastStage = -1, zoomed = false;

  function progress() {
    const b = section.getBoundingClientRect();
    const total = b.height - window.innerHeight;
    return total > 0 ? clamp(-b.top / total) : 0;
  }

  function point(k: Key) {
    if (live && view) {
      const c = view.canvas as HTMLCanvasElement, r = c.getBoundingClientRect();
      const f = r.width / (c.clientWidth || 1), p = view.project(k);
      return { x: r.left + p.x * f, y: r.top + p.y * f, z: p.z as number };
    }
    const r = still.getBoundingClientRect();
    return { x: r.left + STILL[k][0] * r.width, y: r.top + STILL[k][1] * r.height, z: 300 };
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

    // moving in for the close-up: face the front and stop taking drags
    const nowZoomed = z1 > 0.02;
    if (nowZoomed !== zoomed) {
      zoomed = nowZoomed;
      section.classList.toggle('is-zoomed', zoomed);
      if (zoomed && view) view.home();
    }

    const bob = REDUCED ? 0 : Math.sin(t * 0.0008) * 7 * (1 - z1);
    tilt.style.transform = `translateY(${bob.toFixed(1)}px)`;

    // zoom about the gold grain, and carry the grain to where the close-up should sit
    const w = obj.offsetWidth, h = obj.offsetHeight;
    const gx = obj.offsetLeft + GX * w, gy = obj.offsetTop + GY * h;
    const tx = (small ? W * 0.5 : W * 0.66) - gx, ty = (small ? H * 0.27 : H * 0.5) - gy;
    const scale = 1 + (small ? 0.6 : 0.5) * z1 + (small ? 0.5 : 0.45) * z2;
    obj.style.transform = `translate(${(tx * z1).toFixed(1)}px, ${(ty * z1).toFixed(1)}px) scale(${scale.toFixed(3)})`;

    if (!small) {
      const sb = stageEl.getBoundingClientRect();
      leaders.setAttribute('viewBox', `0 0 ${W} ${H}`);
      (['enhancer', 'mutation', 'promoter'] as Key[]).forEach((k) => {
        const line = leaders.querySelector(`[data-l="${k}"]`) as SVGPolylineElement;
        const dot = leaders.querySelector(`[data-d="${k}"]`) as SVGCircleElement;
        const lab = stageEl.querySelector(`[data-label="${k}"]`) as HTMLElement;
        const a = point(k), lb = lab.getBoundingClientRect();
        const ax = a.x - sb.left, ay = a.y - sb.top;
        const lx2 = lb.left - sb.left - 14, ly2 = lb.top - sb.top + 14;
        const elbow = Math.max(ax + 16, lx2 - 64);
        line.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${elbow.toFixed(1)},${ly2.toFixed(1)} ${lx2.toFixed(1)},${ly2.toFixed(1)}`);
        dot.setAttribute('cx', ax.toFixed(1)); dot.setAttribute('cy', ay.toFixed(1));
        // a point that has turned to the far side lets go of its label
        const facing = smooth(20, 170, a.z);
        const keep = (k === 'mutation' ? 1 : 1 - z1) * facing;
        line.style.opacity = dot.style.opacity = keep.toFixed(2);
        lab.style.opacity = ((k === 'mutation' ? 1 : 1 - z1) * (0.25 + 0.75 * facing)).toFixed(2);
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

  try {
    const url = '/assets/home/chromatin/chromatin.js';
    const mod = await import(/* @vite-ignore */ url);
    view = mod.init(glHost, { home: true, homeDelay: 1100 });
    const canvas = view.canvas as HTMLCanvasElement;
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', () => section.classList.add('is-touched'), { once: true });
    await view.ready;
    live = true;
    section.classList.add('is-3d');
  } catch {
    view = null;
    section.classList.add('no-3d');
  }
}
