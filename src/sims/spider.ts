import type { SimDef } from './engine';
import { alpha, arrow, clamp, label, lerp } from './draw';

const S = {
  field: 'Electric field in the air',
  threads: 'Silk threads',
  breeze: 'Light breeze',
  go: 'Let go',
  ratio: (r: number) => `Lift is ${r.toFixed(2)} × the spider's weight`,
  need: 'It needs more than 1 to take off.',
  ready: 'The spider is on tiptoe, silk out. Press Let go.',
  failed: 'Not enough lift. The spider hops and lands again.',
  flying: 'Lift-off. The charged silk is pushed up and away from the charged ground.',
  calm: 'calm, clear day',
  storm: 'misty or stormy',
  flights: (n: number) => `Flights: ${n}`,
  weight: 'weight',
  lift: 'lift',
};

/**
 * Lift on the silk as a multiple of the spider's weight.
 * Each thread carries charge q, and the atmosphere's field E pushes on it with
 * force qE, so lift ∝ threads × field. A breeze adds drag on the silk.
 * Scaled so that a spiderling with about 20 threads lifts off near 2.5 kV/m.
 */
export function liftRatio(threads: number, fieldKvPerM: number, breeze: boolean): number {
  return 0.02 * threads * fieldKvPerM + (breeze ? 0.25 : 0);
}

type Phase = 'perched' | 'hop' | 'flying';

export const spider: SimDef = {
  id: 'spider',
  aspect: 0.95,
  params: [
    { key: 'field', kind: 'range', label: S.field, min: 0, max: 6, step: 0.25, value: 0.5, format: (v) => `${v} kV/m` },
    { key: 'threads', kind: 'range', label: S.threads, min: 1, max: 30, step: 1, value: 4, format: (v) => String(v) },
    { key: 'breeze', kind: 'toggle', label: S.breeze, value: false },
    { key: 'go', kind: 'action', label: S.go },
  ],
  discoveries: [
    { id: 'liftoff', label: 'Charged silk in an electric field can lift a spider', hint: 'Raise the field, let out more silk, and let go.' },
    { id: 'nowind', label: 'It can take off with no wind at all', hint: 'Switch the breeze off and still take off.' },
    { id: 'weak', label: 'On a calm, clear day the field is too weak', hint: 'Set the field to 0.5 kV/m or less, let out all the silk, and try.' },
  ],
  create(host) {
    let phase: Phase = 'perched';
    let clock = 0;
    let x = 0;
    let y = 0;
    let vy = 0;
    let flights = 0;

    const ratio = () => liftRatio(host.get<number>('threads'), host.get<number>('field'), host.get<boolean>('breeze'));
    const say = () => host.readout(`${S.ratio(ratio())}. ${ratio() > 1 ? S.ready : S.need}`);
    say();

    return {
      param() {
        if (phase === 'perched') say();
      },
      action(key) {
        if (key !== 'go' || phase !== 'perched') return;
        clock = 0;
        if (ratio() > 1) {
          phase = 'flying';
          x = 0;
          y = 0;
          vy = 0;
          flights++;
          host.readout(S.flying);
          host.discover('liftoff');
          if (!host.get<boolean>('breeze')) host.discover('nowind');
        } else {
          phase = 'hop';
          host.readout(`${S.failed} ${S.ratio(ratio())}.`);
          if (host.get<number>('field') <= 0.5 && host.get<number>('threads') >= 20) host.discover('weak');
        }
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;
        const field = host.get<number>('field');
        const threads = host.get<number>('threads');
        const breeze = host.get<boolean>('breeze');
        clock += dt;

        if (phase === 'hop') {
          y = Math.sin(clamp(clock / 0.5, 0, 1) * Math.PI) * 14;
          if (clock > 0.5) {
            phase = 'perched';
            y = 0;
          }
        } else if (phase === 'flying') {
          vy += (ratio() - 1) * 140 * dt + 30 * dt;
          y += vy * dt;
          x += (breeze ? 46 : 6) * dt;
          if (y > h) {
            phase = 'perched';
            x = 0;
            y = 0;
            say();
          }
        }

        // ---- air
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, p.sky);
        sky.addColorStop(1, p.skyLow);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // field: positive charge aloft, negative on the ground and plants
        const strength = clamp(field / 6, 0, 1);
        for (let i = 0; i < 6; i++) {
          const fx = w * (0.12 + i * 0.155);
          arrow(ctx, fx, h * 0.12, fx, h * 0.12 + 16 + strength * 26, alpha(p.pond, 0.12 + strength * 0.5), 1.5, 6);
        }
        for (let i = 0; i < 7; i++) {
          label(ctx, '+', w * (0.08 + i * 0.14), h * 0.06, { color: alpha(p.earth, 0.3 + strength * 0.7), font: p.font, size: 15, weight: 700, align: 'center' });
        }
        label(ctx, field <= 0.5 ? S.calm : field >= 3 ? S.storm : '', w - 10, h * 0.06 + 22, { color: p.ink3, font: p.font, size: 11, align: 'right' });

        // ---- ground and the leaf tip the spider climbs to
        const ground = h * 0.9;
        ctx.fillStyle = p.grass;
        ctx.fillRect(0, ground, w, h - ground);
        for (let i = 0; i < 8; i++) {
          label(ctx, '−', w * (0.06 + i * 0.125), ground + (h - ground) / 2, { color: '#ffffff', font: p.font, size: 15, weight: 700, align: 'center' });
        }
        const tipX = w * 0.36;
        const tipY = h * 0.68;
        ctx.strokeStyle = p.treeDeep;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.12, ground);
        ctx.quadraticCurveTo(w * 0.16, tipY + 30, tipX - 26, tipY + 10);
        ctx.stroke();
        ctx.fillStyle = p.tree;
        ctx.beginPath();
        ctx.moveTo(tipX - 52, tipY + 18);
        ctx.quadraticCurveTo(tipX - 20, tipY - 12, tipX + 10, tipY);
        ctx.quadraticCurveTo(tipX - 18, tipY + 22, tipX - 52, tipY + 18);
        ctx.fill();
        label(ctx, '−', tipX - 24, tipY + 6, { color: '#ffffff', font: p.font, size: 14, weight: 700, align: 'center' });

        // ---- spider and silk
        const sx = tipX + x;
        const sy = tipY - 11 - y;
        const lean = breeze ? 0.5 : 0.08;
        const spread = 0.25 + strength * 0.9; // like charges on the threads push them apart
        const silk = h * 0.3;
        ctx.lineWidth = 1;
        for (let i = 0; i < threads; i++) {
          const k = threads === 1 ? 0 : i / (threads - 1) - 0.5;
          const ang = -Math.PI / 2 + lean + k * spread + Math.sin(t * 1.3 + i) * 0.03;
          const ex = sx + Math.cos(ang) * silk;
          const ey = sy - 4 + Math.sin(ang) * silk;
          ctx.strokeStyle = alpha(p.ink, 0.5);
          ctx.beginPath();
          ctx.moveTo(sx, sy - 4);
          ctx.quadraticCurveTo(lerp(sx, ex, 0.5) + k * 10, lerp(sy, ey, 0.5), ex, ey);
          ctx.stroke();
          if (i % 3 === 0) label(ctx, '−', lerp(sx, ex, 0.7), lerp(sy, ey, 0.7), { color: p.pond, font: p.font, size: 12, weight: 700, align: 'center' });
        }
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(1.6, 1.6);
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 4; i++) {
          for (const side of [-1, 1]) {
            ctx.beginPath(); // on tiptoe: legs straight, body raised
            ctx.moveTo(0, 0);
            ctx.lineTo(side * (5 + i * 2.5), -3 + i);
            ctx.lineTo(side * (8 + i * 3), 6);
            ctx.stroke();
          }
        }
        ctx.fillStyle = p.ink;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath(); // the two long spinnerets, raised
        ctx.moveTo(-1.5, -2);
        ctx.lineTo(-3, -8);
        ctx.moveTo(1.5, -2);
        ctx.lineTo(3, -8);
        ctx.stroke();
        ctx.restore();

        // ---- lift against weight
        const r = ratio();
        const mx = w - 30;
        const mTop = h * 0.3;
        const mH = h * 0.5;
        const yFor = (v: number) => mTop + mH * (1 - clamp(v / 3, 0, 1));
        ctx.fillStyle = alpha(p.ink, 0.12);
        ctx.fillRect(mx, mTop, 12, mH);
        ctx.fillStyle = r > 1 ? p.canopy : p.earth;
        ctx.fillRect(mx, yFor(r), 12, mTop + mH - yFor(r));
        ctx.fillStyle = p.ink;
        ctx.fillRect(mx - 6, yFor(1) - 1, 24, 2);
        label(ctx, S.weight, mx - 10, yFor(1), { color: p.ink, font: p.font, size: 11, align: 'right' });
        label(ctx, S.lift, mx + 6, mTop - 12, { color: p.ink2, font: p.font, size: 11, align: 'center' });
        label(ctx, S.flights(flights), 12, 20, { color: p.ink, font: p.font, size: 14, weight: 700, plate: alpha(p.paper, 0.8) });
      },
    };
  },
};
