// Projects hero: every project as a card on a tilted ring. It drifts slowly, follows
// the page as it scrolls, and turns when dragged (with a little glide after release).
// Cards on the far side are turned round so their picture always faces the viewer.

export function initRing(root: HTMLElement) {
  const spin = root.querySelector<HTMLElement>('[data-ring-spin]');
  const cards = [...root.querySelectorAll<HTMLElement>('[data-ring-card]')];
  if (!spin || !cards.length) return;
  const n = cards.length;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DRIFT = reduce ? 0 : -2.6; // degrees a second
  let R = 600;
  let rot = -14;
  let vel = DRIFT;
  let dragging = false;
  let hover = false;
  let moved = 0;
  let lastX = 0;
  let lastMove = 0;
  let lastScroll = scrollY;
  let last = performance.now();
  let live = true;

  const measure = () => {
    R = (cards[0]!.offsetWidth * 1.13) / (2 * Math.tan(Math.PI / n));
    const narrow = innerWidth <= 900;
    spin.style.transform = `translateZ(${-R}px) rotateX(${narrow ? -17 : -19}deg) rotateZ(${narrow ? -4 : -6}deg)`;
  };

  const draw = () => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360 + rot;
      const cos = Math.cos((a * Math.PI) / 180);
      const c = cards[i]!;
      c.style.transform = `rotateY(${a}deg) translateZ(${R}px)${cos < 0 ? ' rotateY(180deg)' : ''}`;
      c.style.opacity = String(0.46 + 0.54 * ((cos + 1) / 2));
      c.style.pointerEvents = cos > 0.2 ? 'auto' : 'none';
      c.tabIndex = cos > 0.2 ? 0 : -1;
    }
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (live) {
      if (!dragging) {
        const target = hover ? 0 : DRIFT;
        vel += (target - vel) * Math.min(1, dt * 1.6);
        rot += vel * dt;
      }
      draw();
    }
    requestAnimationFrame(tick);
  };

  root.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = 0;
    lastX = e.clientX;
    lastMove = performance.now();
    vel = 0;
    root.classList.add('is-drag');
  });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const now = performance.now();
    const deg = (dx / R) * 57.3 * 1.25;
    rot += deg;
    moved += Math.abs(dx);
    const dt = Math.max(0.008, (now - lastMove) / 1000);
    vel = Math.max(-220, Math.min(220, deg / dt));
    lastX = e.clientX;
    lastMove = now;
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    root.classList.remove('is-drag');
    if (performance.now() - lastMove > 120) vel = 0;
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // A drag is not a click.
  root.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
  root.addEventListener('pointerover', (e) => { hover = !!(e.target as HTMLElement).closest('[data-ring-card]'); });
  root.addEventListener('pointerleave', () => { hover = false; });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') rot += 360 / n;
    if (e.key === 'ArrowRight') rot -= 360 / n;
  });

  addEventListener('scroll', () => { rot -= (scrollY - lastScroll) * 0.05; lastScroll = scrollY; }, { passive: true });
  addEventListener('resize', measure);
  if ('IntersectionObserver' in window) new IntersectionObserver((en) => { live = en[0]!.isIntersecting; }).observe(root);
  measure();
  draw();
  requestAnimationFrame(tick);
}
