import type { SimDef } from './engine';
import { alpha, clamp, label, lerp, mix, roundRect } from './draw';

export type Packing = 'bare' | 'random' | 'layers';
export type Result = 'safe' | 'bruised' | 'burst';

const S = {
  packing: 'Packing',
  bare: 'None',
  random: 'Random (box B)',
  layers: 'Layers (box A)',
  height: 'Drop height',
  drop: 'Drop it',
  bruise: 'bruises',
  burst: 'bursts',
  force: 'Force on the tomato',
  crush: 'crush distance',
  ready: (h: number) => `Ready to drop from ${h} m.`,
  safe: (peak: number) => `Safe. The force peaked at ${peak} N, below the bruising line.`,
  bruised: (peak: number) => `Bruised. The force peaked at ${peak} N.`,
  burstMsg: (peak: number) => `Burst. The packing ran out and the force shot up to ${peak} N.`,
  layersNote: ' Each layer gave way in turn and used up part of the energy.',
  randomNote: ' Same materials, but they did not give way in order.',
};

export const BRUISE = 60; // newtons
export const BURST = 140;
const MASS = 0.2; // kg: tomato plus box
const TOMATO_STIFFNESS = 6000; // N/m once the packing is used up

interface Stage {
  /** crush distance of this stage in metres */
  stroke: number;
  /** force at the start and end of the stage in newtons */
  from: number;
  to: number;
}

/**
 * Each packing is a series of stages that crush one after another.
 * Layered (box A) follows the order measured in the jackfruit by Lazarus et al. (2023):
 * the tubes deform first, at a steady force; then the cones, where the force rises
 * as each cone widens; and last the pad between them.
 * Random (box B): the same material is badly used, so it starts with a
 * sharp peak and offers less than half the crush distance.
 */
const STAGES: Record<Packing, Stage[]> = {
  bare: [],
  random: [
    { stroke: 0.006, from: 58, to: 58 },
    { stroke: 0.029, from: 40, to: 40 },
  ],
  layers: [
    { stroke: 0.03, from: 30, to: 30 }, // tubes
    { stroke: 0.02, from: 36, to: 44 }, // cones
    { stroke: 0.02, from: 44, to: 52 }, // pad
  ],
};

export interface DropOutcome {
  energy: number;
  peak: number;
  result: Result;
  /** force against crush distance, for the graph */
  curve: { x: number; f: number }[];
  /** how many packing stages were fully crushed */
  crushed: number;
}

/** What happens to the tomato when the box is dropped from `height` metres. */
export function dropOutcome(packing: Packing, height: number): DropOutcome {
  const energy = MASS * 9.81 * height;
  let left = energy;
  let x = 0;
  let peak = 0;
  let crushed = 0;
  const curve: { x: number; f: number }[] = [{ x: 0, f: 0 }];
  for (const s of STAGES[packing]) {
    const capacity = ((s.from + s.to) / 2) * s.stroke;
    curve.push({ x, f: s.from });
    if (left <= capacity) {
      // Stops part-way through this stage: solve ½(f0 + f(d))·d = left for d.
      const k = (s.to - s.from) / s.stroke;
      const d = k === 0 ? left / s.from : (-s.from + Math.sqrt(s.from * s.from + 2 * k * left)) / k;
      const f = s.from + k * d;
      peak = Math.max(peak, s.from, f);
      curve.push({ x: x + d, f }, { x: x + d, f: 0 });
      left = 0;
      break;
    }
    left -= capacity;
    x += s.stroke;
    peak = Math.max(peak, s.from, s.to);
    curve.push({ x, f: s.to });
    crushed++;
  }
  if (left > 0) {
    // Packing used up: the tomato itself has to stop the rest, like a stiff spring.
    // Work done = base·d + ½·k·d² must equal the energy left; solve for d.
    const base = curve[curve.length - 1]!.f;
    const d = (-base + Math.sqrt(base * base + 2 * TOMATO_STIFFNESS * left)) / TOMATO_STIFFNESS;
    const f = base + TOMATO_STIFFNESS * d;
    peak = Math.max(peak, f);
    curve.push({ x: x + d, f }, { x: x + d, f: 0 });
  }
  const result: Result = peak >= BURST ? 'burst' : peak >= BRUISE ? 'bruised' : 'safe';
  return { energy, peak: Math.round(peak), result, curve, crushed };
}

type Phase = 'ready' | 'falling' | 'crushing' | 'done';

export const jackfruit: SimDef = {
  id: 'jackfruit',
  aspect: 0.95,
  params: [
    {
      key: 'packing',
      kind: 'choice',
      label: S.packing,
      value: 'layers',
      options: [
        { value: 'bare', label: S.bare },
        { value: 'random', label: S.random },
        { value: 'layers', label: S.layers },
      ],
    },
    { key: 'height', kind: 'range', label: S.height, min: 0.25, max: 3, step: 0.25, value: 1, format: (v) => `${v} m` },
    { key: 'drop', kind: 'action', label: S.drop },
  ],
  discoveries: [
    { id: 'safe', label: 'Layers that collapse in turn protect the tomato', hint: 'Drop the layered box from 1 metre.' },
    { id: 'same', label: 'Same materials, different arrangement, worse result', hint: 'Now drop the random box from the same height.' },
    { id: 'limit', label: 'Every design has a limit', hint: 'Raise the height until even the layered box fails.' },
  ],
  create(host) {
    let phase: Phase = 'ready';
    let clock = 0;
    let outcome: DropOutcome | null = null;
    let layersSafeAt = 0;

    const ready = () => host.readout(S.ready(host.get<number>('height')));
    ready();

    return {
      param() {
        if (phase !== 'falling' && phase !== 'crushing') {
          phase = 'ready';
          outcome = null;
          ready();
        }
      },
      action(key) {
        if (key !== 'drop' || phase === 'falling' || phase === 'crushing') return;
        outcome = dropOutcome(host.get<string>('packing') as Packing, host.get<number>('height'));
        phase = 'falling';
        clock = 0;
      },
      frame(ctx, dt) {
        const { w, h, palette: p } = host;
        const packing = host.get<string>('packing') as Packing;
        const height = host.get<number>('height');
        clock += dt;
        const fallTime = host.reduced ? 0.25 : 0.35 + Math.sqrt(height) * 0.3;
        const crushTime = host.reduced ? 0.5 : 1.4;
        if (phase === 'falling' && clock >= fallTime) {
          phase = 'crushing';
          clock = 0;
        }
        if (phase === 'crushing' && clock >= crushTime && outcome) {
          phase = 'done';
          const o = outcome;
          let text = o.result === 'safe' ? S.safe(o.peak) : o.result === 'bruised' ? S.bruised(o.peak) : S.burstMsg(o.peak);
          if (packing === 'layers' && o.result === 'safe') text += S.layersNote;
          if (packing === 'random' && o.result !== 'safe') text += S.randomNote;
          host.readout(text);
          if (packing === 'layers' && o.result === 'safe' && height >= 1) {
            layersSafeAt = Math.max(layersSafeAt, height);
            host.discover('safe');
          }
          if (packing === 'random' && o.result !== 'safe' && layersSafeAt >= height) host.discover('same');
          if (packing === 'layers' && o.result !== 'safe') host.discover('limit');
        }
        const progress = phase === 'crushing' ? clamp(clock / crushTime, 0, 1) : phase === 'done' ? 1 : 0;

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);

        // ---- left: the drop
        const colW = w * 0.4;
        const ground = h * 0.9;
        const top = h * 0.1;
        const mPx = (ground - top) / 3.4;
        ctx.fillStyle = p.grass;
        ctx.fillRect(0, ground, w, h - ground);
        ctx.strokeStyle = alpha(p.ink, 0.3);
        ctx.lineWidth = 1;
        for (let m = 0; m <= 3; m++) {
          const y = ground - m * mPx;
          ctx.beginPath();
          ctx.moveTo(10, y);
          ctx.lineTo(20, y);
          ctx.stroke();
          label(ctx, `${m} m`, 24, y - (m === 0 ? 8 : 0), { color: p.ink3, font: p.font, size: 11 });
        }
        const box = Math.min(colW * 0.5, 74);
        const bx = colW * 0.62 - box / 2;
        const restY = ground - box;
        const fallen = phase === 'ready' ? 0 : phase === 'falling' ? (clock / fallTime) ** 2 : 1;
        const by = lerp(restY - height * mPx, restY, fallen);
        const o = outcome;
        const stages = STAGES[packing];
        const totalStroke = stages.reduce((s, st) => s + st.stroke, 0) || 1;
        const crushX = o ? o.curve[o.curve.length - 1]!.x * progress : 0;
        const squash = packing === 'bare' ? 0 : clamp(crushX / totalStroke, 0, 1);

        // cardboard box, squashing from the bottom as the packing crushes
        const boxH = box * (1 - 0.3 * squash);
        const boxTop = by + (box - boxH);
        ctx.fillStyle = mix(p.sun, p.bark, 0.6);
        roundRect(ctx, bx, boxTop, box, boxH, 5);
        ctx.fill();
        const inner = box * 0.8;
        const ix = bx + (box - inner) / 2;
        const iy = boxTop + (boxH - inner * (1 - 0.3 * squash)) / 2;
        const ih = inner * (1 - 0.3 * squash);
        ctx.fillStyle = p.paper;
        roundRect(ctx, ix, iy, inner, ih, 3);
        ctx.fill();
        // packing
        ctx.strokeStyle = p.ink3;
        ctx.fillStyle = p.ink3;
        ctx.lineWidth = 1.5;
        if (packing === 'layers') {
          for (let k = 0; k < 6; k++) {
            const x = ix + 4 + (k * (inner - 8)) / 5;
            const coneH = ih * 0.2 * (1 - clamp(squash * 3 - 1, 0, 1) * 0.8); // cones flatten second
            ctx.beginPath(); // outward-pointing cones along the bottom
            ctx.moveTo(x - 4, iy + ih - 1 - coneH);
            ctx.lineTo(x + 4, iy + ih - 1 - coneH);
            ctx.lineTo(x, iy + ih - 1);
            ctx.closePath();
            ctx.fill();
            const tubeH = ih * 0.2 * (1 - clamp(squash * 3, 0, 1) * 0.75); // tubes shorten first
            ctx.strokeRect(x - 3, iy + ih - coneH - tubeH - 2, 6, tubeH);
          }
        } else if (packing === 'random') {
          for (let k = 0; k < 14; k++) {
            const x = ix + 5 + ((k * 37) % 100) / 100 * (inner - 10);
            const y = iy + 5 + ((k * 61) % 100) / 100 * (ih - 10);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(k * 1.7);
            if (k % 3 === 0) {
              ctx.beginPath();
              ctx.moveTo(-4, -3);
              ctx.lineTo(4, -3);
              ctx.lineTo(0, 5);
              ctx.closePath();
              ctx.fill();
            } else ctx.strokeRect(-2.5, -6, 5, 12);
            ctx.restore();
          }
        }
        // the tomato
        const tr = inner * 0.2;
        const tx = ix + inner / 2;
        const ty = iy + ih * 0.42;
        const state: Result = phase === 'done' && o ? o.result : 'safe';
        if (state === 'burst') {
          ctx.fillStyle = '#c0392b';
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(tx + Math.cos(a) * tr * 0.9, ty + Math.sin(a) * tr * 0.7, tr * 0.55, tr * 0.35, a, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = state === 'bruised' ? '#9a3324' : '#d94a35';
        ctx.beginPath();
        ctx.ellipse(tx, ty, tr * (state === 'burst' ? 0.8 : 1), tr * (state === 'safe' ? 0.9 : 0.72), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f7d4f';
        ctx.fillRect(tx - 1.5, ty - tr * 0.95, 3, 5);

        // ---- right: force on the tomato as the packing crushes
        const gx = colW + 34;
        const gy = h * 0.14;
        const gw = w - gx - 14;
        const gh = h * 0.58;
        const fMax = 200;
        const xMax = 0.09;
        const GX = (x: number) => gx + (clamp(x, 0, xMax) / xMax) * gw;
        const GY = (f: number) => gy + gh * (1 - clamp(f, 0, fMax) / fMax);
        ctx.fillStyle = p.paper;
        roundRect(ctx, gx - 4, gy - 8, gw + 8, gh + 16, 8);
        ctx.fill();
        for (const [f, text, colour] of [
          [BRUISE, S.bruise, p.sun],
          [BURST, S.burst, p.earth],
        ] as const) {
          ctx.strokeStyle = colour;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(gx, GY(f));
          ctx.lineTo(gx + gw, GY(f));
          ctx.stroke();
          ctx.setLineDash([]);
          label(ctx, text, gx + gw - 4, GY(f) - 9, { color: p.ink2, font: p.font, size: 11, align: 'right' });
        }
        ctx.strokeStyle = p.ink3;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy + gh);
        ctx.lineTo(gx + gw, gy + gh);
        ctx.stroke();
        label(ctx, S.force, gx, gy - 22, { color: p.ink, font: p.font, size: 12, weight: 700 });
        label(ctx, S.crush, gx + gw, gy + gh + 16, { color: p.ink3, font: p.font, size: 11, align: 'right' });
        label(ctx, '0', gx - 6, gy + gh, { color: p.ink3, font: p.font, size: 11, align: 'right' });
        label(ctx, `${fMax} N`, gx - 2, gy - 4, { color: p.ink3, font: p.font, size: 11, align: 'right' });

        if (o && progress > 0) {
          const end = o.curve[o.curve.length - 1]!.x * progress;
          ctx.strokeStyle = o.result === 'safe' ? p.canopy : p.earth;
          ctx.lineWidth = 3;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          let prev = o.curve[0]!;
          ctx.moveTo(GX(prev.x), GY(prev.f));
          for (const pt of o.curve.slice(1)) {
            if (pt.x > end && pt.x > prev.x) {
              const k = (end - prev.x) / (pt.x - prev.x);
              ctx.lineTo(GX(end), GY(lerp(prev.f, pt.f, k)));
              break;
            }
            if (pt.x > end) break;
            ctx.lineTo(GX(pt.x), GY(pt.f));
            prev = pt;
          }
          ctx.stroke();
        }
        if (phase === 'done' && o) {
          label(ctx, `${o.peak} N`, GX(o.curve[o.curve.length - 1]!.x), GY(o.peak) - 14, {
            color: p.ink,
            font: p.font,
            size: 14,
            weight: 700,
            align: 'center',
            plate: alpha(p.bg, 0.9),
          });
        }
      },
    };
  },
};
