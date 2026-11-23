import type { SimDef } from './engine';
import { alpha, arrow, clamp, label, mix, roundRect } from './draw';

const S = {
  humid: 'Humid air',
  grow: 'Hold to grow the drop',
  hold: 'Press and hold to grow the drop, then let go',
  dryHold: 'The air is dry: no drop forms, so nothing can launch.',
  short: 'Too small a drop. The spore never cleared its own wall.',
  far: 'Too big a drop. The spore shot across and stuck to the far wall.',
  good: 'Just right. It cleared the wall, fell out of the pore, and the air took it.',
  growing: 'The drop is growing at the base of the spore',
  freed: (n: number) => `Spores set free: ${n}`,
  wall: 'pore wall',
  wind: 'moving air',
};

/**
 * How far a spore travels sideways before air drag stops it, as a fraction of
 * the pore width, for a drop grown to `size` (0..1).
 *
 * The surface energy released when the drop merges grows with the drop's area
 * (∝ size²). That becomes kinetic energy (∝ speed²), so launch speed ∝ size.
 * At this scale drag stops the spore within a distance ∝ its launch speed.
 */
export function launchRange(size: number): number {
  return 1.5 * clamp(size, 0, 1);
}

export const CLEAR_MIN = 0.16; // must get this far to escape its own wall
export const CLEAR_MAX = 0.9; // beyond this it hits the opposite wall

export type Outcome = 'short' | 'good' | 'far';

export function outcomeFor(size: number): Outcome {
  const r = launchRange(size);
  return r < CLEAR_MIN ? 'short' : r > CLEAR_MAX ? 'far' : 'good';
}

interface Flight {
  t: number;
  range: number;
  y0: number;
  outcome: Outcome;
  done: boolean;
}

export const spore: SimDef = {
  id: 'spore',
  aspect: 1.02,
  params: [
    { key: 'humid', kind: 'toggle', label: S.humid, value: true },
    { key: 'grow', kind: 'hold', label: S.grow },
  ],
  discoveries: [
    { id: 'launch', label: 'A merging water drop fires the spore', hint: 'Grow a drop and let go. Get one spore out of the pore.' },
    { id: 'five', label: 'The launch is tiny: just far enough to clear the wall', hint: 'Set five spores free.' },
    { id: 'dry', label: 'No moisture, no launch', hint: 'Switch off the humid air and try to launch.' },
  ],
  create(host) {
    let size = 0;
    let holding = false;
    let dryHold = 0;
    let slot = 0;
    let freed = 0;
    let flight: Flight | null = null;
    const stuck: { x: number; y: number }[] = [];
    const traces: { range: number; y0: number; outcome: Outcome }[] = [];
    const SLOTS = [0.2, 0.34, 0.48, 0.62];
    host.readout(S.hold);

    function release() {
      if (!holding) return;
      holding = false;
      if (size < 0.03 || flight) {
        size = 0;
        return;
      }
      const outcome = outcomeFor(size);
      flight = { t: 0, range: launchRange(size), y0: SLOTS[slot]!, outcome, done: false };
      traces.push({ range: flight.range, y0: flight.y0, outcome });
      if (traces.length > 5) traces.shift();
      size = 0;
    }

    return {
      hold(key, down) {
        if (key !== 'grow') return;
        if (down) holding = true;
        else release();
      },
      pointer(p) {
        if (p.type === 'down') holding = true;
        else if (p.type === 'up') release();
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;
        const humid = host.get<boolean>('humid');
        const wallW = w * 0.2;
        const gapL = wallW;
        const gapR = w - wallW;
        const gapW = gapR - gapL;
        const poreBottom = h * 0.74;
        const sporeR = Math.max(6, w * 0.022);

        if (holding && !flight) {
          if (humid) {
            size = Math.min(1, size + dt * 0.62);
            host.readout(S.growing);
          } else {
            dryHold += dt;
            host.readout(S.dryHold);
            if (dryHold > 0.8) host.discover('dry');
          }
        }

        if (flight) {
          flight.t += dt * (host.reduced ? 1.4 : 1);
          const f = flight;
          const tau = 0.16;
          const sx = f.range * gapW * (1 - Math.exp(-f.t / tau));
          const fall = 150 * (f.t - tau * (1 - Math.exp(-f.t / tau)));
          const x = gapL + sporeR + sx;
          const y = f.y0 * h + fall;
          if (f.outcome === 'far' && x >= gapR - sporeR) {
            stuck.push({ x: gapR - sporeR * 0.6, y });
            host.readout(S.far);
            f.done = true;
          } else if (f.outcome === 'short' && f.t > 0.5) {
            stuck.push({ x: gapL + sporeR * 0.6, y: Math.min(y, poreBottom - 6) });
            host.readout(S.short);
            f.done = true;
          } else if (f.outcome === 'good' && y > h + 20) {
            freed++;
            host.readout(`${S.good} ${S.freed(freed)}.`);
            host.discover('launch');
            if (freed >= 5) host.discover('five');
            f.done = true;
          }
          if (f.done) {
            flight = null;
            slot = (slot + 1) % SLOTS.length;
            if (stuck.length > 7) stuck.shift();
          }
        }

        // ---- background: open air below the bracket
        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);
        const flesh = mix(p.bark, p.sun, 0.35);
        const fleshDeep = mix(p.barkDeep, p.sun, 0.15);
        ctx.fillStyle = flesh;
        roundRect(ctx, -10, -10, wallW + 10, poreBottom + 10, 14);
        ctx.fill();
        roundRect(ctx, gapR, -10, wallW + 10, poreBottom + 10, 14);
        ctx.fill();
        ctx.fillStyle = alpha(p.pondSoft, humid ? (p.dark ? 0.18 : 0.55) : 0);
        ctx.fillRect(gapL, 0, gapW, poreBottom);
        label(ctx, S.wall, wallW / 2, 18, { color: p.dark ? p.ink : '#2b1a10', font: p.font, size: 11, align: 'center' });

        // moving air below
        for (let k = 0; k < 3; k++) {
          const y = poreBottom + (h - poreBottom) * (0.3 + k * 0.25);
          const x0 = ((t * 60 + k * 90) % (w + 80)) - 60;
          arrow(ctx, x0, y, x0 + 46, y - 4, alpha(p.ink3, 0.55), 2, 7);
        }
        label(ctx, S.wind, w - 10, h - 12, { color: p.ink3, font: p.font, size: 11, align: 'right' });

        // earlier attempts, so the visitor can calibrate
        ctx.setLineDash([2, 5]);
        ctx.lineWidth = 1.5;
        for (const tr of traces) {
          ctx.strokeStyle = alpha(tr.outcome === 'good' ? p.canopy : p.earth, 0.5);
          ctx.beginPath();
          for (let s = 0; s <= 1.2; s += 0.04) {
            const tau = 0.16;
            const x = gapL + sporeR + tr.range * gapW * (1 - Math.exp(-s / tau));
            const y = tr.y0 * h + 150 * (s - tau * (1 - Math.exp(-s / tau)));
            if (x > gapR - sporeR) break;
            if (s === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);

        const drawSpore = (x: number, y: number, ring = false) => {
          ctx.fillStyle = fleshDeep;
          ctx.beginPath();
          ctx.ellipse(x, y, sporeR * 1.25, sporeR * 0.85, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = alpha('#ffffff', 0.35);
          ctx.beginPath();
          ctx.ellipse(x - sporeR * 0.3, y - sporeR * 0.25, sporeR * 0.4, sporeR * 0.22, -0.3, 0, Math.PI * 2);
          ctx.fill();
          if (ring) {
            ctx.strokeStyle = alpha(p.earth, 0.5 + 0.4 * Math.sin(t * 4));
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, sporeR * 2.1, 0, Math.PI * 2);
            ctx.stroke();
          }
        };

        // spores waiting on the left wall, each on its little stalk
        SLOTS.forEach((sy, i) => {
          const y = sy * h;
          ctx.strokeStyle = fleshDeep;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(gapL - 2, y + sporeR * 0.9);
          ctx.lineTo(gapL + sporeR * 0.4, y + sporeR * 0.5);
          ctx.stroke();
          if (flight && i === slot) return;
          drawSpore(gapL + sporeR, y, i === slot && !flight);
        });
        for (const s of stuck) drawSpore(s.x, s.y);

        // the growing drop
        if (!flight && size > 0) {
          const y = SLOTS[slot]! * h;
          const r = sporeR * (0.25 + size * 1.25);
          ctx.fillStyle = alpha(p.pond, 0.85);
          ctx.beginPath();
          ctx.arc(gapL + sporeR * 0.5, y + sporeR * 0.75 + r * 0.4, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = alpha('#ffffff', 0.6);
          ctx.beginPath();
          ctx.arc(gapL + sporeR * 0.5 - r * 0.3, y + sporeR * 0.75 + r * 0.1, r * 0.25, 0, Math.PI * 2);
          ctx.fill();
        }

        if (flight) {
          const tau = 0.16;
          const sx = flight.range * gapW * (1 - Math.exp(-flight.t / tau));
          const fall = 150 * (flight.t - tau * (1 - Math.exp(-flight.t / tau)));
          let x = gapL + sporeR + sx;
          const y = flight.y0 * h + fall;
          if (y > poreBottom) x += (y - poreBottom) * 0.9; // carried off by the air
          drawSpore(x, y);
        }

        // drop-size gauge
        const gx = gapL + gapW * 0.1;
        const gw = gapW * 0.8;
        const gy = poreBottom - 16;
        ctx.fillStyle = alpha(p.ink, 0.14);
        roundRect(ctx, gx, gy, gw, 7, 3.5);
        ctx.fill();
        ctx.fillStyle = p.pond;
        roundRect(ctx, gx, gy, gw * size, 7, 3.5);
        ctx.fill();

        label(ctx, S.freed(freed), w / 2, h - 34, {
          color: p.ink,
          font: p.font,
          size: 14,
          weight: 700,
          align: 'center',
          plate: alpha(p.paper, 0.85),
        });
      },
    };
  },
};
