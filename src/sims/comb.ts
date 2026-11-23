import type { SimDef } from './engine';
import { alpha, label, mix, roundRect } from './draw';

export type Shape = 'tri' | 'sq' | 'hex' | 'circ';

const NAMES: Record<Shape, string> = { tri: 'Triangles', sq: 'Squares', hex: 'Hexagons', circ: 'Circles' };

const S = {
  shape: 'Cell shape',
  wax: 'Wax to build with',
  cells: (n: number) => `${n} cells`,
  status: (name: string, n: number, wax: number) => `${name}: ${n} cells of honey from ${wax} units of wax.`,
  gaps: ' Circles cannot share walls, and the gaps between them hold nothing.',
  best: (pct: number) => ` That is ${pct}% more than squares.`,
  untried: '?',
};

/**
 * Wall needed per cell, for cells that each enclose one unit of area.
 * In a tiling every wall is shared by two cells, so each cell pays for half
 * its perimeter. Circles cannot share walls, so each pays for all of it.
 *
 *   hexagon   side a: area (3√3/2)a² = 1 → perimeter 6a = 3.722 → half = 1.861
 *   square    side 1:                       perimeter 4       → half = 2.000
 *   triangle  side s: area (√3/4)s² = 1  → perimeter 3s = 4.559 → half = 2.280
 *   circle    radius r: πr² = 1          → circumference 2πr = 3.545 (not shared)
 */
export const WALL_PER_CELL: Record<Shape, number> = {
  hex: 3 * Math.sqrt(2 / (3 * Math.sqrt(3))),
  sq: 2,
  tri: 1.5 * Math.sqrt(4 / Math.sqrt(3)),
  circ: 2 * Math.sqrt(Math.PI),
};

export function cellsBuilt(shape: Shape, wax: number): number {
  return Math.floor(wax / WALL_PER_CELL[shape]);
}

interface Cell {
  x: number;
  y: number;
  up?: boolean;
}

/** Cell centres for one unit of area per cell, nearest to the origin first. */
function layout(shape: Shape, count: number): Cell[] {
  const cells: Cell[] = [];
  const span = 9;
  if (shape === 'sq') {
    for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) cells.push({ x: i, y: j });
  } else if (shape === 'hex') {
    const a = Math.sqrt(2 / (3 * Math.sqrt(3)));
    for (let q = -span; q <= span; q++)
      for (let r = -span; r <= span; r++) cells.push({ x: a * Math.sqrt(3) * (q + r / 2), y: a * 1.5 * r });
  } else if (shape === 'circ') {
    const rad = 1 / Math.sqrt(Math.PI);
    for (let q = -span; q <= span; q++)
      for (let r = -span; r <= span; r++) cells.push({ x: 2 * rad * (q + r / 2), y: Math.sqrt(3) * rad * r });
  } else {
    const s = Math.sqrt(4 / Math.sqrt(3));
    const rowH = (s * Math.sqrt(3)) / 2;
    for (let i = -span * 2; i <= span * 2; i++)
      for (let j = -span; j <= span; j++) {
        const up = (i + j) % 2 === 0;
        cells.push({ x: (i * s) / 2, y: j * rowH + (up ? rowH / 6 : -rowH / 6), up });
      }
  }
  cells.sort((a, b) => a.x * a.x + a.y * a.y * 1.35 - (b.x * b.x + b.y * b.y * 1.35));
  return cells.slice(0, count);
}

export const comb: SimDef = {
  id: 'comb',
  aspect: 0.98,
  params: [
    {
      key: 'shape',
      kind: 'choice',
      label: S.shape,
      value: 'sq',
      options: (['tri', 'sq', 'hex', 'circ'] as Shape[]).map((value) => ({ value, label: NAMES[value] })),
    },
    { key: 'wax', kind: 'range', label: S.wax, min: 20, max: 100, step: 5, value: 60, format: (v) => `${v} units` },
  ],
  discoveries: [
    { id: 'all', label: 'Four shapes, four different amounts of honey', hint: 'Build with every shape.' },
    { id: 'hex', label: 'Hexagons store the most honey for the same wax', hint: 'Compare the bars after trying all four.' },
    { id: 'gaps', label: 'Circles waste wax and leave gaps', hint: 'Build with circles and look between them.' },
  ],
  create(host) {
    const tried = new Set<Shape>(['sq']);
    let shown = 0;

    function update() {
      const shape = host.get<string>('shape') as Shape;
      const wax = host.get<number>('wax');
      tried.add(shape);
      const n = cellsBuilt(shape, wax);
      let text = S.status(NAMES[shape], n, wax);
      if (shape === 'circ') {
        text += S.gaps;
        host.discover('gaps');
      }
      if (tried.size === 4) {
        host.discover('all');
        if (shape === 'hex') {
          host.discover('hex');
          text += S.best(Math.round((n / cellsBuilt('sq', wax) - 1) * 100));
        }
      }
      host.readout(text);
    }
    update();

    return {
      param() {
        update();
      },
      frame(ctx, dt) {
        const { w, h, palette: p } = host;
        const shape = host.get<string>('shape') as Shape;
        const wax = host.get<number>('wax');
        const n = cellsBuilt(shape, wax);
        shown += (n - shown) * Math.min(1, dt * (host.reduced ? 30 : 9));
        const visible = Math.round(shown);

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);
        const chartH = h * 0.26;
        const areaH = h - chartH;
        // One unit of area is `u` × `u` pixels, sized so the fullest comb still fits.
        const u = Math.sqrt((w * areaH * 0.5) / 54);
        const cx = w / 2;
        const cy = areaH / 2;
        const honey = mix(p.sun, p.earth, 0.18);
        const waxColour = mix(p.sun, p.bark, 0.55);

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, areaH);
        ctx.clip();
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, u * 0.09);
        ctx.strokeStyle = waxColour;
        ctx.fillStyle = honey;
        for (const c of layout(shape, visible)) {
          const x = cx + c.x * u;
          const y = cy + c.y * u;
          ctx.beginPath();
          if (shape === 'sq') ctx.rect(x - u / 2, y - u / 2, u, u);
          else if (shape === 'circ') ctx.arc(x, y, u / Math.sqrt(Math.PI) - ctx.lineWidth / 2, 0, Math.PI * 2);
          else if (shape === 'hex') {
            const a = u * Math.sqrt(2 / (3 * Math.sqrt(3)));
            for (let k = 0; k < 6; k++) {
              const ang = Math.PI / 6 + (k * Math.PI) / 3;
              const px = x + a * Math.cos(ang);
              const py = y + a * Math.sin(ang);
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
          } else {
            const s = u * Math.sqrt(4 / Math.sqrt(3));
            const rowH = (s * Math.sqrt(3)) / 2;
            const dir = c.up ? 1 : -1;
            ctx.moveTo(x, y - dir * (rowH * 2) / 3);
            ctx.lineTo(x + s / 2, y + dir * rowH / 3);
            ctx.lineTo(x - s / 2, y + dir * rowH / 3);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        label(ctx, S.cells(n), 14, 20, { color: p.ink, font: p.font, size: 18, weight: 700, plate: alpha(p.paper, 0.85) });

        // ---- comparison bars: one per shape, filled in as each is tried
        const order: Shape[] = ['tri', 'sq', 'hex', 'circ'];
        const max = cellsBuilt('hex', 100);
        const rowH = (chartH - 14) / 4;
        ctx.fillStyle = p.paper;
        ctx.fillRect(0, areaH, w, chartH);
        ctx.fillStyle = p.line;
        ctx.fillRect(0, areaH, w, 1);
        order.forEach((s, i) => {
          const y = areaH + 9 + i * rowH;
          const active = s === shape;
          label(ctx, NAMES[s], 14, y + rowH / 2, { color: active ? p.ink : p.ink3, font: p.font, size: 12, weight: active ? 700 : 500 });
          const bx = w * 0.3;
          const bw = w * 0.56;
          ctx.fillStyle = alpha(p.ink, 0.08);
          roundRect(ctx, bx, y + rowH * 0.2, bw, rowH * 0.6, 4);
          ctx.fill();
          if (tried.has(s)) {
            const count = cellsBuilt(s, wax);
            ctx.fillStyle = active ? honey : alpha(p.ink3, 0.55);
            roundRect(ctx, bx, y + rowH * 0.2, (bw * count) / max, rowH * 0.6, 4);
            ctx.fill();
            label(ctx, String(count), bx + bw + 8, y + rowH / 2, { color: p.ink, font: p.font, size: 12, weight: 700 });
          } else {
            label(ctx, S.untried, bx + bw + 8, y + rowH / 2, { color: p.ink3, font: p.font, size: 12 });
          }
        });
      },
    };
  },
};
