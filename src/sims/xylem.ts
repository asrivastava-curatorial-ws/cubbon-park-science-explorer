import type { SimDef } from './engine';
import { alpha, approach, clamp, label, lerp, loupe, roundRect } from './draw';

const S = {
  width: 'Tube width',
  sun: 'Sun on the leaves',
  rise: 'Capillary rise',
  tree: '20 m banyan',
  status: (d: string, h: string) => `In a tube ${d} wide, water climbs ${h} by capillary action. The treetop is 20 m up.`,
  pulled: 'Water evaporating from the leaves pulls the whole column up to the top.',
  vessel: 'as fine as a vessel in wood',
};

const TREE_M = 20;

/** Slider position (0..100) to inner tube diameter in millimetres, on a log scale from 2 mm to 0.02 mm. */
export function tubeWidth(slider: number): number {
  return Math.pow(10, lerp(Math.log10(2), Math.log10(0.02), clamp(slider, 0, 100) / 100));
}

/**
 * Jurin's law for water in a clean glass tube that it wets completely:
 *   h = 4γ / (ρ g d)   with γ = 0.0728 N/m, ρ = 1000 kg/m³, g = 9.81 m/s².
 * Diameter in millimetres in, height in metres out.
 */
export function capillaryRise(diameterMm: number): number {
  return (4 * 0.0728) / (1000 * 9.81 * (diameterMm / 1000));
}

export function formatLength(m: number): string {
  if (m >= 1) return `${m.toFixed(1)} m`;
  if (m >= 0.01) return `${Math.round(m * 100)} cm`;
  return `${(m * 1000).toFixed(0)} mm`;
}

function formatWidth(mm: number): string {
  return mm >= 0.1 ? `${mm.toFixed(mm >= 1 ? 1 : 2)} mm` : `${Math.round(mm * 1000)} µm`;
}

export const xylem: SimDef = {
  id: 'xylem',
  aspect: 0.95,
  params: [
    { key: 'width', kind: 'range', label: S.width, min: 0, max: 100, step: 1, value: 10, format: (v) => formatWidth(tubeWidth(v)) },
    { key: 'sun', kind: 'toggle', label: S.sun, value: false },
  ],
  discoveries: [
    { id: 'thin', label: 'The thinner the tube, the higher water climbs', hint: 'Narrow the tube and watch the height.' },
    { id: 'short', label: 'Capillary action alone stops far below the treetop', hint: 'Make the tube as thin as it goes. Does the water reach the leaves?' },
    { id: 'pull', label: 'Evaporation from the leaves pulls the water column up', hint: 'Switch on the sun.' },
  ],
  create(host) {
    let column = 0; // metres of water standing in the trunk
    let shown = 0;

    function say() {
      const d = tubeWidth(host.get<number>('width'));
      const rise = capillaryRise(d);
      if (host.get<boolean>('sun')) host.readout(S.pulled);
      else host.readout(S.status(formatWidth(d), formatLength(rise)));
      if (d <= 0.06) host.discover('thin');
      if (host.get<number>('width') >= 98) host.discover('short');
    }
    say();

    return {
      param() {
        say();
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;
        const d = tubeWidth(host.get<number>('width'));
        const rise = capillaryRise(d);
        const sun = host.get<boolean>('sun');
        const target = sun ? TREE_M * 0.93 : rise;
        column = approach(column, target, sun ? 7 : 14, dt);
        shown = approach(shown, rise, 3, dt * (1 + Math.abs(shown - rise) * 8));
        if (sun && column >= TREE_M * 0.9) host.discover('pull');

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);
        const ground = h * 0.9;
        ctx.fillStyle = p.soil;
        ctx.fillRect(0, ground, w, h - ground);

        // ---- the tree, drawn to scale against a height ruler
        const tx = w * 0.7;
        const top = h * 0.07;
        const mPx = (ground - top) / TREE_M;
        const trunkW = w * 0.075;
        ctx.strokeStyle = alpha(p.ink, 0.25);
        ctx.lineWidth = 1;
        for (let m = 0; m <= TREE_M; m += 5) {
          const y = ground - m * mPx;
          ctx.beginPath();
          ctx.moveTo(w * 0.47, y);
          ctx.lineTo(w * 0.5, y);
          ctx.stroke();
          label(ctx, `${m} m`, w * 0.46, y - (m === 0 ? 7 : 0), { color: p.ink3, font: p.font, size: 11, align: 'right' });
        }
        ctx.fillStyle = p.bark;
        roundRect(ctx, tx - trunkW / 2, top + 5 * mPx, trunkW, ground - top - 5 * mPx, 4);
        ctx.fill();
        // hanging prop roots, the banyan's signature
        ctx.strokeStyle = p.barkDeep;
        ctx.lineWidth = 2;
        for (const off of [-0.2, -0.12, 0.13, 0.21]) {
          ctx.beginPath();
          ctx.moveTo(tx + off * w, top + 6.5 * mPx);
          ctx.lineTo(tx + off * w, ground - Math.abs(off) * 40);
          ctx.stroke();
        }
        ctx.fillStyle = p.tree;
        for (const [ox, oy, r] of [
          [-0.17, 5.5, 0.13],
          [0.0, 3.6, 0.16],
          [0.16, 5.6, 0.13],
          [-0.08, 6.6, 0.12],
          [0.09, 6.8, 0.12],
        ] as const) {
          ctx.beginPath();
          ctx.arc(tx + ox * w, top + oy * mPx, r * w, 0, Math.PI * 2);
          ctx.fill();
        }
        if (sun) {
          ctx.fillStyle = alpha(p.sun, 0.9);
          ctx.beginPath();
          ctx.arc(w * 0.93, h * 0.09, 13, 0, Math.PI * 2);
          ctx.fill();
          // water vapour leaving the crown
          for (let k = 0; k < 10; k++) {
            const phase = (t * 0.5 + k * 0.1) % 1;
            ctx.fillStyle = alpha(p.pond, 0.6 * (1 - phase));
            ctx.beginPath();
            ctx.arc(tx + (k - 4.5) * w * 0.04, top + 3.2 * mPx - phase * 30, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // the water column inside the trunk
        const colH = Math.max(column * mPx, 1.5);
        ctx.fillStyle = p.pond;
        roundRect(ctx, tx - 3.5, ground - colH, 7, colH, 3);
        ctx.fill();
        if (!sun) {
          const y = ground - Math.max(rise * mPx, 2);
          ctx.strokeStyle = p.pond;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(tx + 6, y);
          ctx.lineTo(tx + trunkW * 0.9, y - 14);
          ctx.stroke();
          label(ctx, `${S.rise} ${formatLength(rise)}`, tx + trunkW * 0.9, y - 24, {
            color: p.ink,
            font: p.font,
            size: 12,
            weight: 700,
            align: 'center',
            plate: alpha(p.paper, 0.9),
          });
        }
        label(ctx, S.tree, tx, ground + (h - ground) / 2, { color: '#ffffff', font: p.font, size: 11, align: 'center' });

        // ---- magnified tube standing in water
        const lr = Math.min(w * 0.165, h * 0.22);
        const lx = lr + 14;
        const ly = h * 0.42;
        loupe(ctx, lx, ly, lr, p.ink, p.paper, () => {
          const pool = ly + lr * 0.55;
          ctx.fillStyle = alpha(p.pond, 0.55);
          ctx.fillRect(lx - lr, pool, lr * 2, lr);
          const inner = lerp(lr * 0.75, lr * 0.07, host.get<number>('width') / 100);
          const waterTop = lerp(pool - lr * 0.1, ly - lr * 0.72, clamp(Math.log10(shown / 0.0148) / 2, 0, 1));
          ctx.fillStyle = alpha(p.pond, 0.85);
          ctx.fillRect(lx - inner / 2, waterTop, inner, pool - waterTop + 4);
          // concave meniscus: water clings to the glass and climbs the walls
          ctx.fillStyle = p.paper;
          ctx.beginPath();
          ctx.ellipse(lx, waterTop, inner / 2, Math.min(inner * 0.3, 7), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = alpha(p.ink, 0.55);
          ctx.fillRect(lx - inner / 2 - 3, ly - lr, 3, lr * 2);
          ctx.fillRect(lx + inner / 2, ly - lr, 3, lr * 2);
        });
        label(ctx, formatLength(shown), lx, ly + lr + 16, { color: p.ink, font: p.font, size: 16, weight: 700, align: 'center' });
        label(ctx, formatWidth(d), lx, ly - lr - 14, { color: p.ink2, font: p.font, size: 12, align: 'center' });
        if (d >= 0.02 && d <= 0.2) {
          label(ctx, S.vessel, 10, ly + lr + 36, { color: p.ink3, font: p.font, size: 11, maxWidth: w * 0.42 });
        }
      },
    };
  },
};
