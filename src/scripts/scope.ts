// The summer school entry on Projects: a simulated view through a confocal endomicroscopy
// probe. The slider brings the probe towards focus and the picture sharpens. It stops at
// focus and never goes past it. Everything is drawn here in code: no real images are used.
const IN_FOCUS = 35; // micrometres, the published working range
const FAR = 200;

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawCells(c: HTMLCanvasElement) {
  const g = c.getContext('2d');
  if (!g) return;
  const S = c.width;
  const r = seeded(11);
  g.fillStyle = '#04140f';
  g.fillRect(0, 0, S, S);
  // soft, uneven background glow
  for (let i = 0; i < 46; i++) {
    const x = r() * S, y = r() * S, R = S * (0.08 + r() * 0.16);
    const f = g.createRadialGradient(x, y, 0, x, y, R);
    f.addColorStop(0, `rgba(30, 150, 116, ${0.05 + r() * 0.09})`);
    f.addColorStop(1, 'rgba(30, 150, 116, 0)');
    g.fillStyle = f;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  const placed: [number, number, number][] = [];
  const nucleus = (x: number, y: number, a: number, bright: number) => {
    const R = S * (0.0125 + r() * 0.006);
    if (placed.some(([px, py, pr]) => Math.hypot(px - x, py - y) < (pr + R) * 1.02)) return;
    placed.push([x, y, R]);
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(1, 0.72 + r() * 0.2);
    const f = g.createRadialGradient(-R * 0.2, -R * 0.2, 0, 0, 0, R);
    f.addColorStop(0, `rgba(222, 255, 240, ${bright})`);
    f.addColorStop(0.55, `rgba(112, 232, 186, ${bright})`);
    f.addColorStop(0.9, `rgba(34, 160, 122, ${bright * 0.9})`);
    f.addColorStop(1, 'rgba(34, 160, 122, 0)');
    g.fillStyle = f;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // glands: rings of nuclei around a dark centre
  const glands = [[0.3, 0.3, 0.135], [0.66, 0.24, 0.115], [0.5, 0.58, 0.15], [0.84, 0.54, 0.12], [0.18, 0.66, 0.12], [0.7, 0.85, 0.125], [0.36, 0.9, 0.1]];
  for (const [gx, gy, gr] of glands) {
    for (let ring = 0; ring < 2; ring++) {
      const R = gr * (1 - ring * 0.26);
      const n = Math.round((R * Math.PI * 2) / 0.03);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.12;
        const wob = 1 + 0.07 * Math.sin(a * 3 + gx * 9) + (r() - 0.5) * 0.07;
        nucleus((gx + Math.cos(a) * R * wob) * S, (gy + Math.sin(a) * R * wob) * S, a, 0.72 + r() * 0.28);
      }
    }
  }
  // the cells between them
  for (let i = 0; i < 2600; i++) {
    const x = r(), y = r();
    if (glands.some(([gx, gy, gr]) => Math.hypot(gx - x, gy - y) < gr * 1.12)) continue;
    nucleus(x * S, y * S, r() * Math.PI, 0.42 + r() * 0.4);
  }
}

// The fibre bundle: a fine honeycomb that stays sharp, because it belongs to the probe.
function drawFibres(c: HTMLCanvasElement) {
  const g = c.getContext('2d');
  if (!g) return;
  const S = c.width, d = 7;
  g.fillStyle = 'rgba(2, 12, 9, 0.34)';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out';
  for (let row = 0, y = 0; y < S + d; row++, y += d * 0.866) {
    for (let x = row % 2 ? d / 2 : 0; x < S + d; x += d) {
      g.beginPath();
      g.arc(x, y, d * 0.44, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function initScope(root: HTMLElement) {
  const cells = root.querySelector<HTMLCanvasElement>('[data-cells]')!;
  const fibres = root.querySelector<HTMLCanvasElement>('[data-fibres]')!;
  const input = root.querySelector<HTMLInputElement>('input')!;
  const out = root.querySelector<HTMLOutputElement>('[data-scope-out]')!;
  drawCells(cells);
  drawFibres(fibres);
  const update = () => {
    const away = FAR - Number(input.value); // slider right = closer to focus
    const sharp = away <= IN_FOCUS;
    const over = Math.max(0, away - IN_FOCUS) / (FAR - IN_FOCUS);
    // blur scales with the view, so phones and desktops look the same
    const px = (0.0015 * (away / IN_FOCUS) * (sharp ? 0.4 : 1) + over * 0.045) * cells.clientWidth;
    cells.style.filter = `blur(${px.toFixed(2)}px) brightness(${(1.18 + over * 0.45).toFixed(2)})`;
    cells.style.transform = `scale(${(1 + over * 0.1).toFixed(3)})`; // keeps the blurred edge outside the circle
    root.classList.toggle('is-sharp', sharp);
    out.textContent = away === 0 ? 'In focus' : sharp ? `In focus · ${away} µm` : `${away} µm away`;
    input.setAttribute('aria-valuetext', out.textContent);
  };
  input.addEventListener('input', update);
  addEventListener('resize', update, { passive: true });
  update();
}
