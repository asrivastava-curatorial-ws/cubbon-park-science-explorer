import type { SimDef } from './engine';
import { alpha, clamp, label, loupe, mix, rng, roundRect } from './draw';

const S = {
  salt: 'Add salt',
  soap: 'Add a drop of soap',
  fresh: 'Fresh water',
  lights: 'Room lights on',
  laser: 'laser',
  screen: 'screen',
  through: (pct: number) => `${pct}% reaches the screen`,
  plain: 'Plain water. The beam crosses it unseen and lands on the screen.',
  salty: 'The salt has dissolved completely. The beam is still invisible inside the water.',
  soapy: (n: number, pct: number) =>
    `${n} ${n === 1 ? 'drop' : 'drops'} of soap. The beam shows up inside the water, and ${pct}% of the light still reaches the screen.`,
  lit: ' With the room lights on it is much harder to see.',
  ions: 'dissolved salt: far too small',
  clusters: 'soap clusters: big enough to scatter',
  water: 'water',
};

const MAX_DROPS = 12;

/**
 * Share of the laser light that makes it through the beaker (Beer–Lambert law).
 * Every soap cluster scatters a little light out of the beam, so the loss
 * compounds with concentration. Dissolved salt scatters effectively nothing.
 */
export function transmission(soapDrops: number): number {
  return Math.exp(-0.21 * clamp(soapDrops, 0, MAX_DROPS));
}

/** How bright the beam looks from the side, 0..1, at a fraction `x` of the way through the beaker. */
export function sideGlow(soapDrops: number, x: number): number {
  if (soapDrops <= 0) return 0;
  const k = 0.21 * soapDrops;
  return clamp(1 - Math.exp(-k * 1.6), 0, 1) * Math.exp(-k * x);
}

export const tyndall: SimDef = {
  id: 'tyndall',
  aspect: 0.8,
  params: [
    { key: 'salt', kind: 'action', label: S.salt },
    { key: 'soap', kind: 'action', label: S.soap },
    { key: 'fresh', kind: 'action', label: S.fresh },
    { key: 'lights', kind: 'toggle', label: S.lights, value: false },
  ],
  discoveries: [
    { id: 'invisible', label: 'Dissolved salt does not make the beam visible', hint: 'Add salt and look inside the water.' },
    { id: 'beam', label: 'A little soap makes the beam appear', hint: 'Add one drop of soap.' },
    { id: 'dim', label: 'Light scattered sideways is lost from the beam', hint: 'Keep adding soap and watch the spot on the screen.' },
  ],
  create(host) {
    let salt = 0;
    let soap = 0;
    let falling: { kind: 'salt' | 'soap'; t: number }[] = [];
    const random = rng(23);
    const specks = Array.from({ length: 70 }, () => ({ x: random(), y: random(), ph: random() * 6.28 }));

    function say() {
      const pct = Math.round(transmission(soap) * 100);
      let text = soap > 0 ? S.soapy(soap, pct) : salt > 0 ? S.salty : S.plain;
      if (host.get<boolean>('lights') && soap > 0) text += S.lit;
      host.readout(text);
    }
    say();

    return {
      param() {
        say();
      },
      action(key) {
        if (key === 'fresh') {
          salt = 0;
          soap = 0;
          falling = [];
        } else if (key === 'salt') {
          salt = Math.min(3, salt + 1);
          falling.push({ kind: 'salt', t: 0 });
          host.discover('invisible');
        } else if (key === 'soap') {
          soap = Math.min(MAX_DROPS, soap + 1);
          falling.push({ kind: 'soap', t: 0 });
          host.discover('beam');
          if (transmission(soap) < 0.25) host.discover('dim');
        }
        say();
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;
        const lights = host.get<boolean>('lights');
        const room = lights ? mix(p.bg, '#ffffff', 0.2) : '#0b0f0d';
        const text = lights ? p.ink2 : '#cfd8d1';
        ctx.fillStyle = room;
        ctx.fillRect(0, 0, w, h);

        const beamY = h * 0.56;
        const bx = w * 0.24;
        const bw = w * 0.5;
        const bTop = h * 0.3;
        const bH = h * 0.52;
        const screenX = w * 0.92;
        const pass = transmission(soap);
        const beamColour = '#ff3b30';
        const visibility = lights ? 0.3 : 1;

        // table
        ctx.fillStyle = lights ? mix(p.bark, p.bg, 0.5) : '#1a1410';
        ctx.fillRect(0, bTop + bH, w, h - bTop - bH);

        // laser pointer
        ctx.fillStyle = lights ? p.ink2 : '#5d6b62';
        roundRect(ctx, w * 0.03, beamY - 7, w * 0.13, 14, 4);
        ctx.fill();
        label(ctx, S.laser, w * 0.095, beamY - 20, { color: text, font: p.font, size: 11, align: 'center' });

        // beaker and water
        const murk = clamp(soap / MAX_DROPS, 0, 1);
        ctx.fillStyle = alpha(lights ? '#bfe3ee' : '#7fb7c9', (lights ? 0.5 : 0.16) + murk * 0.12);
        roundRect(ctx, bx, bTop + bH * 0.12, bw, bH * 0.88, 6);
        ctx.fill();
        ctx.strokeStyle = alpha(lights ? p.ink : '#dfe9e2', 0.6);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, bTop);
        ctx.lineTo(bx, bTop + bH);
        ctx.lineTo(bx + bw, bTop + bH);
        ctx.lineTo(bx + bw, bTop);
        ctx.stroke();

        // things dropping in
        for (let i = falling.length - 1; i >= 0; i--) {
          const f = falling[i]!;
          f.t += dt * 1.4;
          const y = bTop - 20 + f.t * bH * 0.8;
          if (f.kind === 'salt') {
            ctx.fillStyle = alpha('#ffffff', clamp(1.2 - f.t, 0, 1)); // crystals vanish as they dissolve
            for (let k = 0; k < 7; k++) ctx.fillRect(bx + bw * (0.38 + k * 0.035), y + (k % 3) * 6, 3, 3);
          } else {
            ctx.fillStyle = alpha('#9be7c4', clamp(1.3 - f.t, 0, 1));
            ctx.beginPath();
            ctx.arc(bx + bw * 0.5, y, 6 * (1 + f.t), 0, Math.PI * 2);
            ctx.fill();
          }
          if (f.t > 1.3) falling.splice(i, 1);
        }

        // ---- the beam. In clear air and clear water it cannot be seen from the side.
        ctx.save();
        ctx.lineCap = 'round';
        if (soap > 0) {
          const parts = 28;
          for (let k = 0; k < parts; k++) {
            const x0 = k / parts;
            const glow = sideGlow(soap, x0) * visibility;
            ctx.strokeStyle = alpha(beamColour, glow);
            ctx.shadowColor = beamColour;
            ctx.shadowBlur = 12 * glow;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(bx + 2 + x0 * (bw - 4), beamY);
            ctx.lineTo(bx + 2 + ((k + 1) / parts) * (bw - 4), beamY);
            ctx.stroke();
          }
          // the clusters that do the scattering twinkle in the beam
          ctx.shadowBlur = 0;
          for (const s of specks.slice(0, 6 + soap * 5)) {
            const twinkle = 0.5 + 0.5 * Math.sin(t * 3 + s.ph);
            ctx.fillStyle = alpha('#ffd2cc', sideGlow(soap, s.x) * twinkle * visibility);
            ctx.beginPath();
            ctx.arc(bx + 4 + s.x * (bw - 8), beamY + (s.y - 0.5) * 5, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.shadowBlur = 0;
        // where the beam meets glass, and the spot on the screen
        for (const [x, strength] of [
          [bx, 1],
          [bx + bw, pass],
        ] as const) {
          ctx.fillStyle = alpha(beamColour, 0.8 * strength * visibility + 0.1 * strength);
          ctx.beginPath();
          ctx.arc(x, beamY, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = lights ? p.paper : '#e9efe9';
        roundRect(ctx, screenX, h * 0.34, 8, h * 0.44, 3);
        ctx.fill();
        ctx.shadowColor = beamColour;
        ctx.shadowBlur = 18 * pass;
        ctx.fillStyle = alpha(beamColour, 0.25 + 0.75 * pass);
        ctx.beginPath();
        ctx.arc(screenX + 1, beamY, 3 + 4 * pass, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        label(ctx, S.screen, screenX + 4, h * 0.3, { color: text, font: p.font, size: 11, align: 'right' });
        label(ctx, S.through(Math.round(pass * 100)), w - 10, h * 0.88, { color: text, font: p.font, size: 13, weight: 700, align: 'right' });

        // ---- magnified view of what is in the water
        const lr = Math.min(w * 0.15, h * 0.2);
        const lx = lr + 12;
        const ly = lr + 12;
        loupe(ctx, lx, ly, lr, lights ? p.ink : '#dfe9e2', lights ? '#d9eef4' : '#17323b', () => {
          if (salt > 0) {
            ctx.fillStyle = lights ? p.ink2 : '#e8f2ec';
            for (let k = 0; k < 10 + salt * 8; k++) {
              const s = specks[k]!;
              ctx.fillRect(lx - lr + s.x * lr * 2, ly - lr + s.y * lr * 2, 1.6, 1.6);
            }
          }
          for (let k = 0; k < Math.min(soap, 6); k++) {
            const s = specks[40 + k]!;
            const cx = lx - lr * 0.6 + s.x * lr * 1.2;
            const cy = ly - lr * 0.6 + s.y * lr * 1.2;
            ctx.fillStyle = alpha('#9be7c4', 0.85);
            ctx.beginPath();
            ctx.arc(cx, cy, lr * 0.16, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = alpha(beamColour, 0.7);
            ctx.lineWidth = 1.2;
            for (let r = 0; r < 5; r++) {
              const a = r * 1.26 + s.ph;
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(a) * lr * 0.2, cy + Math.sin(a) * lr * 0.2);
              ctx.lineTo(cx + Math.cos(a) * lr * 0.36, cy + Math.sin(a) * lr * 0.36);
              ctx.stroke();
            }
          }
        });
        const caption = soap > 0 ? S.clusters : salt > 0 ? S.ions : S.water;
        label(ctx, caption, lx + lr + 10, ly - lr * 0.5, { color: text, font: p.font, size: 12, maxWidth: w - (lx + lr + 16) });
      },
    };
  },
};
