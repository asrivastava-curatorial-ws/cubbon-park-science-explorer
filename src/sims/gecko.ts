import type { SimDef } from './engine';
import { alpha, arrow, clamp, label, lerp, mix, roundRect, smooth } from './draw';

const S = {
  tips: 'Tips per hair',
  load: 'Weight to hold',
  pull: 'Toe position',
  pullUp: 'peeled',
  pullDown: 'loaded',
  drag: 'Drag down to grip, up to peel',
  wall: 'wall',
  toe: 'toe pad',
  grip: 'Grip',
  loadMark: 'load',
  relaxed: 'The hairs are barely touching. Drag the toe down the wall.',
  holding: (g: number, l: number) => `Holding. Grip is ${g.toFixed(1)} body weights, the load is ${l}.`,
  slipping: (g: number, l: number) => `Not enough: grip ${g.toFixed(1)}, load ${l}. Drag further, or split the tips.`,
  slipped: 'It slipped. Too few hair tips were touching the wall.',
  peeled: 'Peeled off. Pulling against the lean lifts every tip at once.',
  times: (n: number) => `×${n}`,
};

/**
 * Grip in units of the gecko's own body weight.
 * `engage` (0..1) is how far the toe has been dragged in the direction the hairs lean:
 * the hairs lie down and more tips touch. Splitting each hair into n finer tips lets
 * more of them reach the surface; total adhesion grows roughly with √n (contact splitting).
 */
export function grip(engage: number, tips: number): number {
  const contact = smooth(0.1, 0.9, clamp(engage, 0, 1));
  return contact * 0.6 * Math.sqrt(tips);
}

export const gecko: SimDef = {
  id: 'gecko',
  aspect: 0.92,
  params: [
    {
      key: 'tips',
      kind: 'choice',
      label: S.tips,
      value: '1',
      options: [
        { value: '1', label: '1' },
        { value: '10', label: '10' },
        { value: '100', label: '100' },
        { value: '1000', label: '1000' },
      ],
    },
    { key: 'load', kind: 'range', label: S.load, min: 1, max: 20, step: 1, value: 1, format: (v) => `${v} × body weight` },
    {
      key: 'pull',
      kind: 'range',
      label: S.pull,
      min: -100,
      max: 100,
      step: 5,
      value: 0,
      format: (v) => (v < -15 ? S.pullUp : v > 10 ? `${v}% ${S.pullDown}` : '0'),
    },
  ],
  discoveries: [
    { id: 'hold', label: 'Leaning hairs grip when dragged the way they lean', hint: 'Hold the gecko\'s own weight. One blunt tip per hair will not do it.' },
    { id: 'peel', label: 'Peeling the other way lets go at once', hint: 'Once it is holding, drag the toe upward.' },
    { id: 'split', label: 'More, finer tips carry far more weight', hint: 'Set the weight to 10 and find a way to hold it.' },
  ],
  create(host) {
    let shear = 0; // -1 (peeled) .. 1 (fully loaded)
    let drag: { y: number; shear: number } | null = null;
    let slip = 0;
    let heldFor = 0;
    let wasHolding = false;
    let hint = true;
    host.readout(S.relaxed);

    const tips = () => Number(host.get<string>('tips'));

    return {
      param(key, value) {
        if (key === 'pull' && slip <= 0) {
          shear = clamp(Number(value) / 100, -1, 1);
          hint = false;
        }
      },
      pointer(p) {
        if (slip > 0) return;
        if (p.type === 'down') {
          drag = { y: p.y, shear };
          hint = false;
        } else if (p.type === 'move' && drag) {
          shear = clamp(drag.shear + (p.y - drag.y) / (host.h * 0.28), -1, 1);
          host.set('pull', Math.round(shear * 20) * 5);
        } else if (p.type === 'up') drag = null;
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;
        const n = tips();
        const load = host.get<number>('load');
        const engage = clamp(shear, 0, 1);
        const g = grip(engage, n);
        const holding = g >= load;

        if (slip > 0) {
          slip -= dt;
          if (slip <= 0) {
            shear = 0;
            host.set('pull', 0);
          }
        } else if (shear < -0.15) {
          if (wasHolding) {
            host.discover('peel');
            host.readout(S.peeled);
            wasHolding = false;
          }
          heldFor = 0;
        } else if (engage > 0.12) {
          if (holding) {
            heldFor += dt;
            host.readout(S.holding(g, load));
            if (heldFor > 0.8) {
              wasHolding = true;
              host.discover('hold');
              if (load >= 10) host.discover('split');
            }
          } else {
            heldFor = 0;
            host.readout(S.slipping(g, load));
            if (!drag && engage > 0.5) {
              slip = 1.1;
              wasHolding = false;
              host.readout(S.slipped);
            }
          }
        }

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);

        // ---- wall
        const wallX = w * 0.2;
        ctx.fillStyle = mix(p.bark, p.bg, 0.25);
        ctx.fillRect(0, 0, wallX, h);
        ctx.strokeStyle = alpha(p.barkDeep, 0.5);
        ctx.lineWidth = 1;
        for (let y = 14; y < h; y += 22) {
          ctx.beginPath();
          ctx.moveTo(wallX * 0.2, y);
          ctx.lineTo(wallX * 0.75, y + 5);
          ctx.stroke();
        }
        label(ctx, S.wall, wallX / 2, 16, { color: p.dark ? p.ink : '#ffffff', font: p.font, size: 11, align: 'center' });

        // ---- toe pad, sliding with the drag (and falling if it slips)
        const fall = slip > 0 ? (1.1 - slip) ** 2 * h * 0.5 : 0;
        const peel = shear < 0 ? -shear : 0;
        const padX = wallX + w * 0.2 + peel * w * 0.08;
        const padY = h * 0.2 + engage * h * 0.1 - peel * h * 0.04 + fall;
        const padH = h * 0.44;
        const padW = w * 0.13;
        ctx.save();
        ctx.translate(padX, padY + padH);
        ctx.rotate(-peel * 0.22); // peeling starts at the tip of the toe
        ctx.translate(-padX, -(padY + padH));
        ctx.fillStyle = mix(p.sun, p.bark, 0.45);
        roundRect(ctx, padX, padY, padW, padH, padW * 0.45);
        ctx.fill();
        label(ctx, S.toe, padX + padW / 2, padY + padH / 2, { color: '#2b1a10', font: p.font, size: 11, align: 'center' });

        // ---- setae: all leaning the same way (down and towards the wall)
        const count = 12;
        const len = padX - wallX + 6;
        const lean = lerp(0.42, 1.18, engage) - peel * 0.5; // radians away from perpendicular
        const contact = slip > 0 ? 0 : smooth(0.1, 0.9, engage);
        ctx.lineCap = 'round';
        for (let i = 0; i < count; i++) {
          const y0 = padY + padH * (0.08 + (i / (count - 1)) * 0.84);
          const reach = Math.min(len / Math.cos(Math.min(lean, 1.25)), len * 2.2);
          let tx = padX - Math.cos(lean) * reach;
          let ty = y0 + Math.sin(lean) * reach;
          if (peel > 0) tx += peel * 10;
          tx = Math.max(tx, wallX + 1);
          ctx.strokeStyle = mix(p.barkDeep, p.ink, 0.3);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(padX + 1, y0);
          ctx.quadraticCurveTo(lerp(padX, tx, 0.55), y0 + (ty - y0) * 0.2, tx, ty);
          ctx.stroke();
          // split tips, flattening against the wall as the hair is loaded
          const fan = n === 1 ? 1 : n === 10 ? 2 : n === 100 ? 3 : 5;
          ctx.lineWidth = n === 1 ? 3.2 : 1.3;
          for (let k = 0; k < fan; k++) {
            const off = fan === 1 ? 0 : (k / (fan - 1) - 0.5) * 9;
            const flat = lerp(3, 9, contact);
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(Math.max(wallX + 1, tx - 4 + peel * 4), ty + off + flat * 0.5);
            ctx.stroke();
          }
          if (contact > 0.05 && peel === 0) {
            ctx.fillStyle = alpha(p.sun, 0.35 + 0.6 * contact);
            ctx.beginPath();
            ctx.arc(wallX + 1.5, ty + 3, 2 + contact * 2.5 * Math.min(1, Math.sqrt(n) / 8 + 0.4), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // ---- hanging weight
        const wx = padX + padW / 2;
        const wy = padY + padH + 8;
        ctx.strokeStyle = p.ink3;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wx, wy - 8);
        ctx.lineTo(wx, wy + 16);
        ctx.stroke();
        const box = 20 + load * 1.6;
        ctx.fillStyle = p.ink2;
        roundRect(ctx, wx - box / 2, wy + 16, box, box, 5);
        ctx.fill();
        label(ctx, S.times(load), wx, wy + 16 + box / 2, { color: p.bg, font: p.font, size: 12, weight: 700, align: 'center' });

        // ---- grip gauge
        const gx = w - 46;
        const gTop = h * 0.14;
        const gH = h * 0.66;
        const scaleMax = 20;
        const yFor = (v: number) => gTop + gH * (1 - clamp(v / scaleMax, 0, 1));
        ctx.fillStyle = alpha(p.ink, 0.12);
        roundRect(ctx, gx, gTop, 16, gH, 8);
        ctx.fill();
        ctx.fillStyle = holding && engage > 0.12 ? p.canopy : p.earth;
        roundRect(ctx, gx, yFor(g), 16, gTop + gH - yFor(g), 8);
        ctx.fill();
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx - 8, yFor(load));
        ctx.lineTo(gx + 24, yFor(load));
        ctx.stroke();
        label(ctx, S.loadMark, gx - 12, yFor(load), { color: p.ink, font: p.font, size: 11, align: 'right' });
        label(ctx, S.grip, gx + 8, gTop - 12, { color: p.ink2, font: p.font, size: 11, align: 'center' });
        label(ctx, g.toFixed(1), gx + 8, gTop + gH + 14, { color: p.ink, font: p.font, size: 14, weight: 700, align: 'center' });

        if (hint) {
          const ax = padX + padW + 26;
          const bob = Math.sin(t * 3) * 5;
          arrow(ctx, ax, padY + padH * 0.3 + bob, ax, padY + padH * 0.62 + bob, p.earth, 3, 10);
          label(ctx, S.drag, w / 2 + 14, h - 16, { color: p.ink2, font: p.font, size: 13, align: 'center', plate: alpha(p.paper, 0.85) });
        }
      },
    };
  },
};
