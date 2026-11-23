import type { SimDef } from './engine';
import { alpha, arrow, clamp, label, lerp, mix, roundRect } from './draw';

const S = {
  circle: 'Hold to circle',
  flap: 'Hold to flap',
  sun: 'Sun strength',
  height: (m: number) => `${Math.round(m)} m`,
  rising: (v: number) => `Climbing ${v.toFixed(1)} m/s on rising air.`,
  sinking: (v: number) => `Sinking ${Math.abs(v).toFixed(1)} m/s.`,
  flapping: 'Flapping: it works, but it burns energy fast.',
  tired: 'Out of energy. Rest by gliding.',
  gliding: 'Gliding. Every glide trades height for distance.',
  landed: 'You came down. Find a thermal sooner next time.',
  energy: 'Energy',
  thermal: 'thermal',
};

const WORLD = 1200; // metres, wraps round
const THERMALS = [250, 650, 1050];
const RADIUS = 60;
const CEILING = 400;

/** Upward speed of the air (m/s) at horizontal distance `dx` from a thermal's core. */
export function updraft(dx: number, altitude: number, sun: number): number {
  const core = 5.5 * clamp(sun, 0, 1);
  const shape = Math.exp(-((dx / RADIUS) ** 2));
  const taper = clamp(altitude / 40, 0.25, 1) * clamp((CEILING - altitude) / 60, 0, 1);
  return core * shape * taper;
}

export const SINK_GLIDE = 0.9;
export const SINK_CIRCLE = 1.2;

function nearestThermal(x: number): { index: number; dx: number } {
  let best = { index: 0, dx: Infinity };
  THERMALS.forEach((tx, index) => {
    let dx = x - tx;
    if (dx > WORLD / 2) dx -= WORLD;
    if (dx < -WORLD / 2) dx += WORLD;
    if (Math.abs(dx) < Math.abs(best.dx)) best = { index, dx };
  });
  return best;
}

export const kite: SimDef = {
  id: 'kite',
  aspect: 0.9,
  params: [
    { key: 'sun', kind: 'range', label: S.sun, min: 0, max: 100, step: 5, value: 70, format: (v) => `${v}%` },
    { key: 'circle', kind: 'hold', label: S.circle },
    { key: 'flap', kind: 'hold', label: S.flap },
  ],
  discoveries: [
    { id: 'climb', label: 'Rising warm air lifts a circling kite', hint: 'Circle inside a thermal and gain 100 metres without flapping.' },
    { id: 'weak', label: 'Weak sun means weak thermals', hint: 'Turn the sun right down, then try to climb in a thermal.' },
    { id: 'cross', label: 'Kites travel by gliding from one thermal to the next', hint: 'Climb in one thermal, glide to another, and climb again.' },
  ],
  create(host) {
    let x = 120;
    let z = 140;
    let energy = 1;
    let circling = false;
    let flapping = false;
    let climbStart = z;
    let climbClean = true;
    let lastClimbThermal = -1;
    let weakTimer = 0;
    let landed = 0;
    let turn = 0;
    let vz = 0;

    return {
      hold(key, down) {
        if (key === 'circle') {
          circling = down;
          if (down) {
            climbStart = z;
            climbClean = true;
          }
        }
        if (key === 'flap') {
          flapping = down;
          if (down) climbClean = false;
        }
      },
      frame(ctx, rawDt, t) {
        const { w, h, palette: p } = host;
        const sun = host.get<number>('sun') / 100;
        const dt = rawDt * 2.2; // the sky is slow; speed it up
        const near = nearestThermal(x);
        const lift = updraft(near.dx, z, sun);

        if (landed > 0) {
          landed -= rawDt;
          if (landed <= 0) {
            z = 140;
            energy = 1;
          }
        } else {
          const canFlap = flapping && energy > 0.02;
          vz = lift - (circling ? SINK_CIRCLE : SINK_GLIDE) + (canFlap ? 2.6 : 0);
          z = Math.min(CEILING, z + vz * dt);
          if (!circling) x = (x + 10 * dt + WORLD) % WORLD;
          energy = clamp(energy + (canFlap ? -0.13 : 0.02) * dt, 0, 1);
          if (circling) turn += rawDt * 2.4;

          if (circling && climbClean && Math.abs(near.dx) < RADIUS) {
            if (z - climbStart >= 100) host.discover('climb');
            if (z - climbStart >= 40) {
              if (lastClimbThermal !== -1 && lastClimbThermal !== near.index) host.discover('cross');
              lastClimbThermal = near.index;
            }
            if (sun <= 0.25 && vz < 0) {
              weakTimer += rawDt;
              if (weakTimer > 3) host.discover('weak');
            }
          }
          if (z <= 0) {
            z = 0;
            landed = 1.8;
            host.readout(S.landed);
          } else if (flapping && energy <= 0.02) host.readout(S.tired);
          else if (flapping) host.readout(S.flapping);
          else if (vz > 0.05) host.readout(S.rising(vz));
          else if (circling) host.readout(S.sinking(vz));
          else host.readout(S.gliding);
        }

        // ---- sky
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, p.sky);
        sky.addColorStop(1, p.skyLow);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        const groundY = h * 0.9;
        const zy = (alt: number) => lerp(groundY - 6, h * 0.08, alt / CEILING);
        const birdX = w * 0.36;
        const scale = w / 420; // pixels per metre
        const sx = (wx: number) => {
          let d = wx - x;
          if (d > WORLD / 2) d -= WORLD;
          if (d < -WORLD / 2) d += WORLD;
          return birdX + d * scale;
        };

        ctx.fillStyle = alpha(p.sun, 0.25 + sun * 0.75);
        ctx.beginPath();
        ctx.arc(w * 0.84, h * 0.13, 12 + sun * 10, 0, Math.PI * 2);
        ctx.fill();

        // ---- thermals: rising streaks whose strength follows the sun
        for (const tx of THERMALS) {
          const px = sx(tx);
          if (px < -120 || px > w + 120) continue;
          const half = RADIUS * scale;
          ctx.fillStyle = alpha(p.sun, 0.05 + sun * 0.1);
          ctx.fillRect(px - half, zy(CEILING - 40), half * 2, groundY - zy(CEILING - 40));
          ctx.strokeStyle = alpha(p.earth, 0.12 + sun * 0.4);
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          for (let k = 0; k < 9; k++) {
            const col = px - half * 0.8 + (k / 8) * half * 1.6;
            const phase = (t * (0.25 + sun * 0.7) + k * 0.37) % 1;
            const y = lerp(groundY, zy(CEILING - 40), phase);
            ctx.beginPath();
            ctx.moveTo(col, y);
            ctx.lineTo(col, y - 14 - sun * 16);
            ctx.stroke();
          }
          label(ctx, S.thermal, px, zy(CEILING - 40) + 12, { color: p.ink2, font: p.font, size: 11, align: 'center' });
        }

        // ---- ground: warm bare patches under the thermals, lawn elsewhere
        ctx.fillStyle = p.grass;
        ctx.fillRect(0, groundY, w, h - groundY);
        for (const tx of THERMALS) {
          const px = sx(tx);
          ctx.fillStyle = mix(p.soil, p.sun, sun * 0.35);
          roundRect(ctx, px - RADIUS * scale, groundY, RADIUS * scale * 2, h - groundY, 0);
          ctx.fill();
        }
        ctx.fillStyle = p.treeDeep;
        for (let k = 0; k < 14; k++) {
          const px = sx((k * 91 + 40) % WORLD);
          if (px < -30 || px > w + 30) continue;
          ctx.beginPath();
          ctx.arc(px, groundY - 9, 11 + (k % 3) * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(px - 1.5, groundY - 6, 3, 8);
        }

        // ---- the kite
        const by = zy(z);
        const bx = birdX + (circling ? Math.sin(turn) * 16 : 0);
        const facing = circling ? Math.cos(turn) : 1;
        const beat = flapping && energy > 0.02 ? Math.sin(t * 14) * 7 : 0;
        ctx.save();
        ctx.translate(bx, by + (circling ? Math.cos(turn) * 3 : 0));
        ctx.scale(Math.sign(facing) || 1, 1);
        ctx.fillStyle = p.ink;
        ctx.beginPath(); // body and forked tail
        ctx.moveTo(11, 0);
        ctx.quadraticCurveTo(0, -4, -10, -1);
        ctx.lineTo(-17, -5);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-17, 5);
        ctx.lineTo(-10, 1);
        ctx.quadraticCurveTo(0, 4, 11, 0);
        ctx.fill();
        ctx.beginPath(); // wings, seen edge-on with a shallow dihedral
        ctx.moveTo(4, 0);
        ctx.quadraticCurveTo(-2, -10 - beat, -8, -22 - beat * 1.6);
        ctx.lineTo(-2, -3);
        ctx.lineTo(-10, 16 + beat);
        ctx.quadraticCurveTo(-1, 8 + beat * 0.6, 4, 0);
        ctx.fill();
        ctx.restore();

        if (Math.abs(vz) > 0.05 && landed <= 0) {
          const up = vz > 0;
          arrow(ctx, bx + 26, by + (up ? 9 : -9), bx + 26, by + (up ? -11 : 11), up ? p.canopy : p.earth, 2.5, 8);
        }

        // ---- instruments
        const barX = w - 22;
        ctx.fillStyle = alpha(p.ink, 0.12);
        roundRect(ctx, barX, h * 0.08, 6, groundY - h * 0.08, 3);
        ctx.fill();
        ctx.fillStyle = p.ink;
        ctx.beginPath();
        ctx.arc(barX + 3, by, 5, 0, Math.PI * 2);
        ctx.fill();
        label(ctx, S.height(z), barX - 6, by, { color: p.ink, font: p.font, size: 13, weight: 700, align: 'right', plate: alpha(p.paper, 0.8) });

        label(ctx, S.energy, 12, 16, { color: p.ink2, font: p.font, size: 11 });
        ctx.fillStyle = alpha(p.ink, 0.12);
        roundRect(ctx, 12, 26, 84, 8, 4);
        ctx.fill();
        ctx.fillStyle = energy > 0.25 ? p.canopy : p.earth;
        roundRect(ctx, 12, 26, 84 * energy, 8, 4);
        ctx.fill();
      },
    };
  },
};
