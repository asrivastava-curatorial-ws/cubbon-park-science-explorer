import type { SimDef } from './engine';
import { DEG, alpha, clamp, label, lerp, loupe, mix, rng, roundRect } from './draw';

const S = {
  wax: 'Wax coating',
  bumps: 'Tiny bumps',
  tilt: 'Tilt',
  dust: 'Sprinkle dust',
  drop: 'Add a drop',
  tap: 'Tap the leaf to drop water',
  air: 'air',
  angle: (a: number) => `Contact angle ${Math.round(a)}°.`,
  wetting: 'The water soaks into the rough surface and spreads flat.',
  flat: 'The drop spreads out and clings.',
  wenzel: 'The drop beads up, but it sinks between the bumps and sticks.',
  cassie: 'The drop sits on the tips of the bumps, on trapped air.',
  superh: 'Superhydrophobic: the drop sits on trapped air and rolls at the slightest tilt.',
};

export type WetState = 'wetting' | 'flat' | 'wenzel' | 'cassie';

export interface Surface {
  /** Apparent contact angle in degrees */
  angle: number;
  state: WetState;
  /** Tilt in degrees at which a drop starts to move. Infinity when it is pinned. */
  rollOff: number;
  /** Share of dust a passing drop carries away, 0..1 */
  pickup: number;
}

const YOUNG_WAX = 105;
const YOUNG_BARE = 35;

/**
 * Wetting model. `bumps` (0..1) sets two things at once, as on a real leaf:
 * the roughness factor r (true area / flat area) and the solid fraction f
 * (how much of the drop's base touches solid when it rides on the tips).
 *
 *   Wenzel (drop fills the texture):        cos θ* = r · cos θY
 *   Cassie–Baxter (drop rides on tips):     cos θ* = f · (cos θY + 1) − 1
 *
 * The drop takes the Cassie state when cos θY < (f − 1)/(r − f), which only a
 * water-repelling (waxy) surface with enough roughness can satisfy.
 */
export function surfaceFor(wax: boolean, bumps: number): Surface {
  const rho = clamp(bumps, 0, 1);
  const r = 1 + 6 * rho * rho;
  const f = 1 - 0.93 * rho;
  const cosY = Math.cos((wax ? YOUNG_WAX : YOUNG_BARE) * DEG);
  if (!wax) {
    const angle = Math.acos(Math.min(1, r * cosY)) / DEG;
    if (angle < 8) return { angle: 0, state: 'wetting', rollOff: Infinity, pickup: 0 };
    return { angle, state: 'flat', rollOff: rho < 0.05 ? 28 : Infinity, pickup: 0.15 };
  }
  const cassie = cosY < (f - 1) / (r - f);
  if (!cassie) {
    const angle = Math.acos(Math.max(-1, r * cosY)) / DEG;
    return { angle, state: 'wenzel', rollOff: rho < 0.03 ? 18 : lerp(22, 70, rho / 0.444), pickup: 0.2 };
  }
  const angle = Math.acos(f * (cosY + 1) - 1) / DEG;
  return { angle, state: 'cassie', rollOff: 2 + 45 * f * f, pickup: 0.95 };
}

interface Drop {
  s: number;
  v: number;
  area: number;
  dust: number;
  age: number;
}

export const lotus: SimDef = {
  id: 'lotus',
  aspect: 0.86,
  params: [
    { key: 'wax', kind: 'toggle', label: S.wax, value: false },
    { key: 'bumps', kind: 'range', label: S.bumps, min: 0, max: 100, step: 1, value: 0, format: (v) => `${v}%` },
    { key: 'tilt', kind: 'range', label: S.tilt, min: 0, max: 40, step: 1, value: 0, format: (v) => `${v}°` },
    { key: 'drop', kind: 'action', label: S.drop },
    { key: 'dust', kind: 'action', label: S.dust },
  ],
  discoveries: [
    { id: 'bead', label: 'Wax and bumps together make a drop sit up as a ball', hint: 'Build a surface with a contact angle above 150°.' },
    { id: 'both', label: 'Neither wax nor bumps works alone', hint: 'Drop water on wax with no bumps, then on bumps with no wax.' },
    { id: 'clean', label: 'A rolling drop carries the dust away', hint: 'Sprinkle dust, then roll drops across a lotus-like surface.' },
  ],
  create(host) {
    const drops: Drop[] = [];
    const wet: { s: number; w: number; life: number }[] = [];
    let dust: { s: number; roll: number; taken: boolean }[] = [];
    const random = rng(7);
    let seenWaxOnly = false;
    let seenBumpsOnly = false;
    let cleaned = 0;
    let hinted = 1;

    const surface = () => surfaceFor(host.get<boolean>('wax'), host.get<number>('bumps') / 100);
    const half = () => host.w * 0.44;

    function addDrop(at: number) {
      hinted = 0;
      if (drops.length >= 5) drops.shift();
      const s = clamp(at, -half() * 0.92, half() * 0.92);
      drops.push({ s, v: 0, area: (host.w * 0.062) ** 2 * Math.PI, dust: 0, age: 0 });
      const wax = host.get<boolean>('wax');
      const rho = host.get<number>('bumps') / 100;
      if (wax && rho < 0.1) seenWaxOnly = true;
      if (!wax && rho > 0.5) seenBumpsOnly = true;
      if (seenWaxOnly && seenBumpsOnly) host.discover('both');
      if (surface().angle >= 150) host.discover('bead');
    }

    function say() {
      const sf = surface();
      const lead = S.angle(sf.angle);
      const tail =
        sf.state === 'cassie' ? (sf.angle >= 150 ? S.superh : S.cassie) : sf.state === 'wenzel' ? S.wenzel : sf.state === 'flat' ? S.flat : S.wetting;
      host.readout(sf.state === 'wetting' ? tail : `${lead} ${tail}`);
    }
    say();

    return {
      param() {
        say();
        if (drops.length > 0 && surface().angle >= 150) host.discover('bead');
      },
      action(key) {
        if (key === 'drop') return addDrop(-half() * 0.55);
        if (key !== 'dust') return;
        dust = [];
        for (let i = 0; i < 16; i++) dust.push({ s: lerp(-half() * 0.9, half() * 0.9, (i + random()) / 16), roll: random(), taken: false });
      },
      pointer(p) {
        if (p.type !== 'down') return;
        const tilt = host.get<number>('tilt') * DEG;
        addDrop((p.x - host.w / 2) / Math.cos(tilt));
      },
      frame(ctx, dt) {
        const { w, h, palette: p } = host;
        const sf = surface();
        const wax = host.get<boolean>('wax');
        const rho = host.get<number>('bumps') / 100;
        const tiltDeg = host.get<number>('tilt');
        const tilt = tiltDeg * DEG;
        const cx = w / 2;
        const cy = h * 0.62;
        const L = half();
        const th = sf.angle * DEG;

        ctx.fillStyle = p.bg;
        ctx.fillRect(0, 0, w, h);

        // ---- physics
        for (const d of drops) {
          d.age += dt;
          if (sf.state === 'wetting') {
            d.area *= Math.exp(-2.2 * dt);
            continue;
          }
          const moving = tiltDeg > sf.rollOff;
          if (moving) {
            const drive = Math.sin(tilt) - Math.sin(sf.rollOff * DEG);
            const slide = sf.state === 'cassie' ? 1 : 0.22;
            d.v += 900 * drive * slide * dt;
            d.v *= Math.exp(-(sf.state === 'cassie' ? 0.4 : 3.5) * dt);
          } else {
            d.v *= Math.exp(-12 * dt);
          }
          d.s += d.v * dt;
          if (Math.abs(d.v) > 4) {
            const reach = Math.sqrt(d.area / Math.PI) * 0.9;
            for (const g of dust) {
              if (g.taken || Math.abs(g.s - d.s) > reach) continue;
              if (g.roll < sf.pickup) {
                g.taken = true;
                d.dust++;
                if (sf.state === 'cassie' && ++cleaned >= 5) host.discover('clean');
              } else {
                g.roll = 2; // this grain stays put for good
              }
            }
          }
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]!;
          if (d.area < 40) {
            wet.push({ s: d.s, w: w * 0.16, life: 1 });
            drops.splice(i, 1);
          } else if (Math.abs(d.s) > L + 40) drops.splice(i, 1);
        }
        for (let i = wet.length - 1; i >= 0; i--) {
          wet[i]!.life -= dt * 0.25;
          if (wet[i]!.life <= 0) wet.splice(i, 1);
        }

        // ---- the tilted leaf
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        const body = wax ? mix(p.tree, p.leaf, 0.25) : mix(p.ink3, p.bg, 0.55);
        ctx.fillStyle = body;
        roundRect(ctx, -L, 0, L * 2, h * 0.07, 6);
        ctx.fill();
        const bumpH = 1 + rho * 7;
        const pitch = lerp(16, 9, rho);
        if (rho > 0.02) {
          ctx.fillStyle = body;
          for (let x = -L + pitch / 2; x < L; x += pitch) {
            ctx.beginPath();
            ctx.ellipse(x, 0, pitch * 0.3, bumpH, 0, Math.PI, 0);
            ctx.fill();
          }
        }
        if (wax) {
          ctx.strokeStyle = alpha(p.paper, p.dark ? 0.35 : 0.8);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-L + 4, -bumpH - 1);
          ctx.lineTo(L - 4, -bumpH - 1);
          ctx.setLineDash([2, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        for (const patch of wet) {
          ctx.fillStyle = alpha(p.pond, 0.35 * patch.life);
          roundRect(ctx, patch.s - patch.w / 2, -1, patch.w, h * 0.035, 4);
          ctx.fill();
        }
        for (const g of dust) {
          if (g.taken) continue;
          ctx.fillStyle = p.soil;
          ctx.beginPath();
          ctx.arc(g.s, -bumpH - 2.5, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const d of drops) {
          ctx.save();
          ctx.translate(0, -bumpH * (sf.state === 'cassie' ? 1 : 0.4));
          if (sf.state === 'wetting' || th < 0.14) {
            const rw = Math.sqrt(d.area) * 0.9;
            ctx.fillStyle = alpha(p.pond, 0.7);
            ctx.beginPath();
            ctx.ellipse(d.s, 0, rw, Math.max(1.5, d.area / (rw * 6)), 0, Math.PI, 0);
            ctx.fill();
          } else {
            const R = Math.sqrt(d.area / (th - Math.sin(th) * Math.cos(th)));
            const yc = R * Math.cos(th);
            const grad = ctx.createRadialGradient(d.s - R * 0.3, yc - R * 0.45, R * 0.05, d.s, yc, R);
            grad.addColorStop(0, alpha('#ffffff', 0.95));
            grad.addColorStop(0.25, alpha(p.pondSoft, p.dark ? 0.75 : 0.95));
            grad.addColorStop(1, alpha(p.pond, 0.85));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(d.s, yc, R, -Math.PI / 2 - th, -Math.PI / 2 + th);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = alpha(p.pond, 0.9);
            ctx.lineWidth = 1.2;
            ctx.stroke();
            for (let k = 0; k < Math.min(d.dust, 8); k++) {
              const a = -Math.PI / 2 + (k - 3.5) * 0.32 + d.s * 0.03;
              ctx.fillStyle = p.soil;
              ctx.beginPath();
              ctx.arc(d.s + Math.cos(a) * R * 0.6, yc + Math.sin(a) * R * 0.6, 2.4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
        ctx.restore();

        // ---- magnified view of where water meets leaf
        const lr = Math.min(w * 0.19, h * 0.24);
        const lx = w - lr - 12;
        const ly = lr + 12;
        loupe(ctx, lx, ly, lr, p.ink, p.bg, () => {
          const base = ly + lr * 0.45;
          const bh = lr * (0.12 + rho * 0.62);
          const bw = lr * 0.42;
          const tips = base - bh;
          const cassie = sf.state === 'cassie';
          // water above the texture
          ctx.fillStyle = alpha(p.pond, 0.75);
          ctx.fillRect(lx - lr, ly - lr, lr * 2, cassie ? tips - (ly - lr) + 2 : base - (ly - lr) + 2);
          if (cassie) {
            ctx.fillStyle = p.bg; // trapped air
            ctx.fillRect(lx - lr, tips + 2, lr * 2, bh);
          }
          ctx.fillStyle = body;
          ctx.fillRect(lx - lr, base, lr * 2, lr);
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.ellipse(lx + i * bw * 1.25, base, bw * 0.3, bh, 0, Math.PI, 0);
            ctx.fill();
            if (wax) {
              ctx.strokeStyle = alpha(p.paper, p.dark ? 0.5 : 0.9);
              ctx.lineWidth = 2;
              ctx.setLineDash([1.5, 3]);
              ctx.beginPath();
              ctx.ellipse(lx + i * bw * 1.25, base, bw * 0.3 + 2, bh + 2, 0, Math.PI, 0);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
          if (cassie && rho > 0.5) {
            label(ctx, S.air, lx + bw * 0.62, base - bh * 0.4, { color: p.ink2, font: p.font, size: 11, align: 'center' });
          }
        });

        label(ctx, `${Math.round(sf.angle)}°`, 14, 22, { color: p.ink, font: p.font, size: 22, weight: 700 });
        if (hinted > 0 && drops.length === 0) {
          label(ctx, S.tap, w * 0.36, h * 0.42, { color: p.ink2, font: p.font, size: 14, align: 'center', plate: alpha(p.paper, 0.9) });
        }
      },
    };
  },
};
