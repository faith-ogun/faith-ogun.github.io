// Home page, below the hero: section reveals, the research-theme switcher,
// the "What's here" preview, the About sentence that fills in, and count-ups.

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function initHome() {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  root.classList.add('js');

  // Count a figure up once, when its card arrives.
  const countUp = (el: HTMLElement) => {
    const end = Number(el.dataset.count);
    if (!end || reduce) return;
    const pre = el.dataset.pre ?? '';
    const post = el.dataset.post ?? '';
    const t0 = performance.now();
    const dur = end > 100 ? 1300 : 700;
    const step = (now: number) => {
      const t = clamp((now - t0) / dur);
      const v = Math.round(end * (1 - Math.pow(1 - t, 3)));
      el.textContent = pre + v.toLocaleString('en-IE') + post;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // Reveal blocks as they enter.
  const reveals = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  const show = (el: HTMLElement) => {
    el.classList.add('is-in');
    const fig = el.querySelector<HTMLElement>('[data-count]');
    if (fig) countUp(fig);
  };
  if (!('IntersectionObserver' in window) || reduce) reveals.forEach((el) => el.classList.add('is-in'));
  else {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { show(e.target as HTMLElement); io.unobserve(e.target); } }),
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    reveals.forEach((el) => io.observe(el));
  }

  // Research themes: one open at a time; its illustration shows beside it.
  const items = [...document.querySelectorAll<HTMLElement>('[data-theme]')];
  const figs = [...document.querySelectorAll<HTMLElement>('[data-theme-fig]')];
  const setTheme = (i: number) => {
    items.forEach((el, j) => {
      el.classList.toggle('is-on', j === i);
      el.querySelector('button')?.setAttribute('aria-expanded', String(j === i));
    });
    figs.forEach((f, j) => f.classList.toggle('is-on', j === i));
  };
  items.forEach((el, i) => {
    el.querySelector('button')?.addEventListener('click', () => setTheme(i));
    if (hover) el.addEventListener('mouseenter', () => setTheme(i));
  });

  // What's here: the picture follows the row under the pointer or focus.
  const rows = [...document.querySelectorAll<HTMLElement>('[data-ix]')];
  const slides = [...document.querySelectorAll<HTMLElement>('[data-ix-slide]')];
  const setRow = (i: number) => {
    rows.forEach((r, j) => r.classList.toggle('is-on', j === i));
    slides.forEach((s, j) => s.classList.toggle('is-on', j === i));
  };
  rows.forEach((r, i) => {
    r.addEventListener('mouseenter', () => setRow(i));
    r.addEventListener('focus', () => setRow(i));
  });

  // Header turns solid after the hero; the About sentence fills in word by word.
  const top = document.querySelector<HTMLElement>('[data-top]');
  const fold = document.querySelector<HTMLElement>('[data-fold]');
  const fill = document.querySelector<HTMLElement>('[data-fill]');
  const words = fill ? [...fill.querySelectorAll<HTMLElement>('.w')] : [];
  if (fill && !reduce) fill.classList.add('fill-ready');
  let lit = -1;
  const onScroll = () => {
    if (top) top.classList.toggle('is-solid', fold ? scrollY > fold.offsetTop + fold.offsetHeight - 90 : scrollY > 40);
    if (fill && !reduce) {
      const r = fill.getBoundingClientRect();
      const n = Math.round(clamp((innerHeight * 0.92 - r.top) / (innerHeight * 0.5)) * words.length);
      if (n !== lit) { lit = n; words.forEach((w, k) => w.classList.toggle('on', k < n)); }
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
}
