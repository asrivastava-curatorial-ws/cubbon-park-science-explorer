import type { SimDef } from './engine';
import { alpha, clamp, label, roundRect } from './draw';
import { brightWavelengths, colourName, cosInside, filmLUT, type FilmLUT } from './color';

const S = {
  view: 'Look at',
  wing: 'Bee wing',
  bubble: 'Soap bubble',
  thick: 'Layer thickness',
  angle: 'Viewing angle',
  pigment: 'Pigment only',
  drain: 'Let the bubble drain',
  drag: 'Drag sideways to tilt',
  none: 'too thin to strengthen any visible colour, so it looks dark',
  pigmentOn: 'Pigment: the same brown from every angle.',
  popped: 'The film got too thin and burst.',
  status: (d: number, a: number, what: string) => `Layer ${Math.round(d)} nm thick, seen at ${Math.round(a)}°: ${what}.`,
  strengthens: (names: string) => `strengthens ${names}`,
};

const N_WING = 1.56; // chitin
const N_SOAP = 1.33; // soapy water

/** Thickness varies across a real wing; u runs base to tip, v across the wing. Returns a multiplier. */
export function wingProfile(u: number, v: number): number {
  return 1.18 - 0.42 * u + 0.07 * Math.sin(9 * u + 3 * v) + 0.05 * Math.cos(13 * v);
}

export const wing: SimDef = {
  id: 'wing',
  aspect: 0.82,
  touch: 'pan-y',
  params: [
    {
      key: 'view',
      kind: 'choice',
      label: S.view,
      value: 'wing',
      options: [
        { value: 'wing', label: S.wing },
        { value: 'bubble', label: S.bubble },
      ],
    },
    { key: 'thick', kind: 'range', label: S.thick, min: 20, max: 600, step: 5, value: 220, format: (v) => `${v} nm` },
    { key: 'angle', kind: 'range', label: S.angle, min: 0, max: 70, step: 1, value: 10, format: (v) => `${v}°` },
    { key: 'pigment', kind: 'toggle', label: S.pigment, value: false },
    { key: 'drain', kind: 'action', label: S.drain },
  ],
  discoveries: [
    { id: 'tilt', label: 'Tilting a thin layer changes its colour', hint: 'Drag across the picture and watch the colours move.' },
    { id: 'black', label: 'A layer far thinner than a light wave shows no colour', hint: 'Make the layer as thin as it will go.' },
    { id: 'pigment', label: 'Pigment looks the same from every angle', hint: 'Switch to pigment only, then tilt.' },
  ],
  create(host) {
    const luts: Record<string, FilmLUT> = { wing: filmLUT(N_WING), bubble: filmLUT(N_SOAP) };
    let dirty = true;
    let draining = false;
    let popped = 0;
    let dragStart: { x: number; angle: number } | null = null;
    let angleMin = host.get<number>('angle');
    let angleMax = angleMin;
    let hint = true;

    function track() {
      const a = host.get<number>('angle');
      angleMin = Math.min(angleMin, a);
      angleMax = Math.max(angleMax, a);
      const swept = angleMax - angleMin;
      const pigment = host.get<boolean>('pigment') && host.get<string>('view') === 'wing';
      if (pigment && swept >= 20) host.discover('pigment');
      if (!pigment && swept >= 35) host.discover('tilt');
      if (!pigment && host.get<number>('thick') <= 30) host.discover('black');
    }

    function say() {
      const view = host.get<string>('view');
      if (view === 'wing' && host.get<boolean>('pigment')) return host.readout(S.pigmentOn);
      const d = host.get<number>('thick');
      const a = host.get<number>('angle');
      const n = view === 'wing' ? N_WING : N_SOAP;
      const peaks = brightWavelengths(n * d * cosInside(a, n));
      const what = peaks.length
        ? S.strengthens(peaks.map((l) => `${colourName(l)} (${Math.round(l / 10) * 10} nm)`).join(' and '))
        : S.none;
      host.readout(S.status(d, a, what));
    }
    say();

    return {
      param(key) {
        if (key === 'view' || key === 'pigment') {
          angleMin = angleMax = host.get<number>('angle');
          draining = false;
        }
        dirty = true;
        track();
        say();
      },
      resize() {
        dirty = true;
      },
      action(key) {
        if (key !== 'drain') return;
        if (host.get<string>('view') !== 'bubble') host.set('view', 'bubble');
        if (host.get<number>('thick') < 200) host.set('thick', 500);
        draining = true;
        dirty = true;
      },
      pointer(p) {
        if (p.type === 'down') {
          dragStart = { x: p.x, angle: host.get<number>('angle') };
          hint = false;
          dirty = true;
        } else if (p.type === 'move' && dragStart) {
          host.set('angle', Math.round(clamp(dragStart.angle + (p.x - dragStart.x) * 0.3, 0, 70)));
        } else if (p.type === 'up') dragStart = null;
      },
      frame(ctx, dt) {
        if (draining) {
          const next = host.get<number>('thick') - (host.reduced ? 120 : 70) * dt;
          if (next <= 20) {
            draining = false;
            popped = 1.6;
            host.set('thick', 20);
            host.discover('black');
            host.readout(S.popped);
          } else host.set('thick', Math.round(next));
          dirty = true;
        }
        if (popped > 0) {
          popped -= dt;
          dirty = true;
          if (popped <= 0) host.set('thick', 500);
        }
        if (!dirty) return;
        dirty = false;

        const { w, h, palette: p } = host;
        const view = host.get<string>('view');
        const d0 = host.get<number>('thick');
        const angle = host.get<number>('angle');
        const pigment = view === 'wing' && host.get<boolean>('pigment');
        const lut = luts[view]!;
        const cell = 5;

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);
        // dark card behind the subject, like the black paper in the experiment
        ctx.fillStyle = '#0c0f0d';
        roundRect(ctx, 8, 8, w - 16, h - 16, 16);
        ctx.fill();

        if (view === 'wing') {
          const bx = w * 0.07;
          const by = h * 0.1;
          const bw = w * 0.86;
          const bh = h * 0.8;
          const X = (u: number) => bx + u * bw;
          const Y = (v: number) => by + v * bh;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(X(0.03), Y(0.56));
          ctx.bezierCurveTo(X(0.2), Y(0.34), X(0.62), Y(0.1), X(0.9), Y(0.21));
          ctx.bezierCurveTo(X(1.01), Y(0.27), X(1.0), Y(0.52), X(0.9), Y(0.63));
          ctx.bezierCurveTo(X(0.7), Y(0.88), X(0.3), Y(0.82), X(0.03), Y(0.56));
          ctx.closePath();
          ctx.clip();
          const cosT = cosInside(angle, N_WING);
          for (let y = by; y < by + bh; y += cell) {
            for (let x = bx; x < bx + bw; x += cell) {
              const u = (x - bx) / bw;
              const v = (y - by) / bh;
              if (pigment) {
                const shade = 0.85 + 0.3 * v - 0.2 * u;
                ctx.fillStyle = `rgb(${Math.round(96 * shade)},${Math.round(60 * shade)},${Math.round(30 * shade)})`;
              } else {
                const [r, g, b] = lut.at(N_WING * d0 * wingProfile(u, v) * cosT);
                // film reflection added on top of the wing's dark melanin
                ctx.fillStyle = `rgb(${Math.min(255, 20 + r * 0.92)},${Math.min(255, 13 + g * 0.92)},${Math.min(255, 9 + b * 0.92)})`;
              }
              ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
            }
          }
          // veins
          ctx.strokeStyle = 'rgba(8,6,4,0.75)';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          const veins: [number, number, number, number, number, number][] = [
            [0.03, 0.56, 0.4, 0.3, 0.86, 0.26],
            [0.03, 0.56, 0.42, 0.5, 0.93, 0.45],
            [0.03, 0.56, 0.4, 0.7, 0.82, 0.68],
            [0.45, 0.33, 0.52, 0.5, 0.5, 0.72],
            [0.68, 0.24, 0.74, 0.45, 0.7, 0.72],
          ];
          for (const [x1, y1, cx, cy, x2, y2] of veins) {
            ctx.beginPath();
            ctx.moveTo(X(x1), Y(y1));
            ctx.quadraticCurveTo(X(cx), Y(cy), X(x2), Y(y2));
            ctx.stroke();
          }
          ctx.restore();
        } else {
          const R = Math.min(w, h) * 0.36;
          const cx = w / 2;
          const cy = h / 2;
          if (popped > 0) {
            ctx.strokeStyle = alpha('#ffffff', clamp(popped, 0, 1) * 0.5);
            ctx.lineWidth = 1.5;
            for (let k = 0; k < 14; k++) {
              const a = (k / 14) * Math.PI * 2;
              const r1 = R * (1.05 + (1.6 - popped) * 0.25);
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
              ctx.lineTo(cx + Math.cos(a) * (r1 + 9), cy + Math.sin(a) * (r1 + 9));
              ctx.stroke();
            }
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, R, 0, Math.PI * 2);
            ctx.clip();
            for (let y = cy - R; y < cy + R; y += cell) {
              // gravity pulls the soap down: thin at the top, thick at the bottom
              const depth = (y - (cy - R)) / (2 * R);
              const d = d0 + 650 * Math.pow(depth, 1.25);
              for (let x = cx - R; x < cx + R; x += cell) {
                const rr = Math.hypot(x - cx, y - cy) / R;
                if (rr > 1) continue;
                const local = clamp(angle + Math.asin(Math.min(1, rr)) * 28, 0, 85);
                const [r, g, b] = lut.at(N_SOAP * (d + 14 * Math.sin(x * 0.05 + y * 0.03)) * cosInside(local, N_SOAP));
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                ctx.fillRect(x, y, cell + 0.5, cell + 0.5);
              }
            }
            ctx.restore();
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, R, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx, cy, R * 0.82, -2.5, -1.9);
            ctx.stroke();
          }
        }

        if (hint) {
          label(ctx, S.drag, w / 2, h - 28, { color: '#e7efe8', font: p.font, size: 13, align: 'center', plate: 'rgba(0,0,0,0.55)' });
        }
        label(ctx, `${angle}°`, 22, 30, { color: '#e7efe8', font: p.font, size: 20, weight: 700 });
      },
    };
  },
};
