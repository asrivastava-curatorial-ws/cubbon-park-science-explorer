import type { SimDef } from './engine';
import { alpha, approach, clamp, label, mix, rng } from './draw';

const S = {
  auto: 'Show me the wave',
  runBack: 'Run the wave backwards',
  press: 'Press on the worm, then sweep from head to tail',
  head: 'head',
  leaf: 'leaf',
  status: (cm: number) => `Crawled ${cm.toFixed(1)} cm.`,
  squeeze: 'Squeezed rings go thin and long. Fat rings grip the soil.',
  reached: 'It reached the leaf. Each wave moved the worm one stride.',
  back: 'It is going backwards: the wave is running from tail to head.',
};

export const SEGMENTS = 12;
const REST = 0.15;
const CM_PER_LEN = 0.8; // one relaxed ring is about 0.8 cm long

/** Length of a ring (in units of its resting length) for a squeeze amount a in 0..1. */
export function ringLength(a: number): number {
  return (0.75 + 0.6 * a) / (0.75 + 0.6 * REST);
}

/** A ring keeps its volume, so as it gets longer it gets thinner: width ∝ 1/√length. */
export function ringWidth(a: number): number {
  return 1 / Math.sqrt(ringLength(a));
}

/**
 * Positions of ring boundaries, given every ring's squeeze and one anchored ring.
 * Index 0 is the tail, the last ring is the head. The anchored ring's centre stays
 * at `anchorX`; every other ring is pushed or pulled by its neighbours.
 */
export function layoutRings(a: number[], anchor: number, anchorX: number): number[] {
  const len = a.map(ringLength);
  const edges = new Array<number>(a.length + 1);
  edges[anchor] = anchorX - len[anchor]! / 2;
  for (let i = anchor; i < a.length; i++) edges[i + 1] = edges[i]! + len[i]!;
  for (let i = anchor - 1; i >= 0; i--) edges[i] = edges[i + 1]! - len[i]!;
  return edges;
}

/**
 * The fattest ring grips the soil. If the gripping ring is squeezed thin it lets go,
 * and the grip passes to whichever ring is now fattest. Returns the index of the gripping ring.
 */
export function nextAnchor(a: number[], anchor: number): number {
  if (a[anchor]! <= 0.45) return anchor;
  let best = anchor;
  for (let i = 0; i < a.length; i++) if (a[i]! < a[best]! - 0.02) best = i;
  return best;
}

export const worm: SimDef = {
  id: 'worm',
  aspect: 0.72,
  touch: 'pan-y',
  params: [
    { key: 'auto', kind: 'hold', label: S.auto },
    { key: 'back', kind: 'hold', label: S.runBack },
  ],
  discoveries: [
    { id: 'thin', label: 'Squeezing a ring makes it long and thin', hint: 'Press on the worm.' },
    { id: 'crawl', label: 'A wave of squeezing moves the worm forward', hint: 'Sweep from head to tail, or hold “Show me the wave”, until it reaches the leaf.' },
    { id: 'reverse', label: 'Reverse the wave and the worm reverses', hint: 'Now sweep from tail to head, or hold “Run the wave backwards”.' },
  ],
  create(host) {
    const a = new Array<number>(SEGMENTS).fill(REST);
    const target = new Array<number>(SEGMENTS).fill(REST);
    let anchor = 0;
    let anchorX = 0;
    let edges = layoutRings(a, anchor, anchorX);
    const startHead = edges[SEGMENTS]!;
    let touch: number | null = null; // world x under the finger
    let auto = false;
    let direction = -1; // -1: head to tail, +1: tail to head
    let wave = -1;
    let camera = edges[SEGMENTS / 2]! + 4;
    let maxHead = startHead;
    let hint = true;
    const random = rng(11);
    const pebbles = Array.from({ length: 60 }, (_, i) => ({ x: i * 2.1 - 30 + random(), y: random(), r: 1 + random() * 2.5 }));
    const LEAF_AT = startHead + 6 / CM_PER_LEN;
    host.readout(S.press);

    const unit = () => host.w / 22; // pixels per resting ring length
    const toWorld = (px: number) => camera + (px - host.w / 2) / unit();

    return {
      hold(key, down) {
        if (key !== 'auto' && key !== 'back') return;
        auto = down;
        direction = key === 'auto' ? -1 : 1;
        if (down) wave = direction < 0 ? SEGMENTS + 1 : -2;
        hint = false;
      },
      pointer(p) {
        if (p.type === 'up') touch = null;
        else {
          touch = toWorld(p.x);
          hint = false;
        }
      },
      frame(ctx, dt, t) {
        const { w, h, palette: p } = host;

        // ---- which rings are being squeezed
        if (auto) {
          wave += direction * dt * 9;
          if (wave < -2) wave = SEGMENTS + 1;
          if (wave > SEGMENTS + 1) wave = -2;
        } else wave = -99;
        for (let i = 0; i < SEGMENTS; i++) {
          const mid = (edges[i]! + edges[i + 1]!) / 2;
          const byFinger = touch != null && Math.abs(mid - touch) < 1.5;
          const byWave = auto && Math.abs(i - wave) < 1.6;
          target[i] = byFinger || byWave ? 1 : REST;
          a[i] = approach(a[i]!, target[i]!, target[i]! > a[i]! ? 7 : 3.5, dt);
          if (a[i]! > 0.9) host.discover('thin');
        }

        // ---- the fattest ring grips the soil; if the grip is squeezed, the grip moves
        const grip = nextAnchor(a, anchor);
        if (grip !== anchor) {
          anchorX = (edges[grip]! + edges[grip + 1]!) / 2;
          anchor = grip;
        }
        edges = layoutRings(a, anchor, anchorX);
        const head = edges[SEGMENTS]!;
        const moved = (head - startHead) * CM_PER_LEN;
        maxHead = Math.max(maxHead, head);
        if (head >= LEAF_AT - 0.3) {
          host.discover('crawl');
          host.readout(S.reached);
        } else if (head < maxHead - 2.5) {
          host.discover('reverse');
          host.readout(S.back);
        } else if (touch != null || auto) host.readout(`${S.status(moved)} ${S.squeeze}`);
        camera += ((edges[0]! + head) / 2 + 4 - camera) * Math.min(1, dt * 3);

        // ---- soil, seen in cross-section
        const u = unit();
        const X = (wx: number) => w / 2 + (wx - camera) * u;
        const surface = h * 0.3;
        const burrow = h * 0.62;
        ctx.fillStyle = p.skyLow;
        ctx.fillRect(0, 0, w, surface);
        ctx.fillStyle = p.grass;
        ctx.fillRect(0, surface - 5, w, 7);
        ctx.fillStyle = p.soil;
        ctx.fillRect(0, surface + 2, w, h - surface);
        for (const s of pebbles) {
          const x = X(s.x);
          if (x < -10 || x > w + 10) continue;
          ctx.fillStyle = alpha(p.soilDeep, 0.7);
          ctx.beginPath();
          ctx.arc(x, surface + 14 + s.y * (h - surface - 20), s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // grass blades mark the distance travelled
        ctx.strokeStyle = p.treeDeep;
        ctx.lineWidth = 2;
        for (let k = -20; k < 60; k++) {
          const x = X(k * 1.25);
          if (x < -5 || x > w + 5) continue;
          ctx.beginPath();
          ctx.moveTo(x, surface - 3);
          ctx.lineTo(x + 3, surface - 11 - (k % 3) * 3);
          ctx.stroke();
        }
        // the burrow
        const thick = u * 1.7;
        ctx.fillStyle = p.soilDeep;
        ctx.fillRect(0, burrow - thick * 0.62, w, thick * 1.24);

        // the leaf to reach
        const lx = X(LEAF_AT + 0.8);
        ctx.fillStyle = p.tree;
        ctx.beginPath();
        ctx.ellipse(lx, burrow, u * 0.9, u * 0.42, -0.25, 0, Math.PI * 2);
        ctx.fill();
        label(ctx, S.leaf, lx, burrow - u * 0.8, { color: '#ffffff', font: p.font, size: 11, align: 'center' });

        // ---- the worm
        const skin = mix('#c9806e', p.soil, p.dark ? 0.25 : 0);
        for (let i = 0; i < SEGMENTS; i++) {
          const x0 = X(edges[i]!);
          const x1 = X(edges[i + 1]!);
          const half = (thick * ringWidth(a[i]!)) / 2;
          const squeezed = a[i]! > 0.5;
          ctx.fillStyle = i === SEGMENTS - 4 || i === SEGMENTS - 5 ? mix(skin, '#f1c0a8', 0.6) : skin;
          ctx.beginPath();
          ctx.ellipse((x0 + x1) / 2, burrow, (x1 - x0) / 2 + 1.5, half, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = alpha('#5a2a20', 0.55);
          ctx.lineWidth = 1.2;
          if (squeezed) {
            // ring muscles tight
            for (let k = 1; k <= 3; k++) {
              const x = x0 + ((x1 - x0) * k) / 4;
              ctx.beginPath();
              ctx.moveTo(x, burrow - half * 0.85);
              ctx.lineTo(x, burrow + half * 0.85);
              ctx.stroke();
            }
          } else {
            // bristles out, gripping the burrow wall
            ctx.strokeStyle = alpha('#3a1a12', 0.8);
            for (const side of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo((x0 + x1) / 2, burrow + side * half * 0.9);
              ctx.lineTo((x0 + x1) / 2 - 3, burrow + side * (half + 4));
              ctx.stroke();
            }
          }
        }
        const hx = X(edges[SEGMENTS]!);
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.ellipse(hx, burrow, u * 0.32, (thick * ringWidth(a[SEGMENTS - 1]!)) / 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        label(ctx, S.head, hx, burrow + thick * 0.95, { color: '#ffffff', font: p.font, size: 11, align: 'center' });
        // the grip
        const gx = X((edges[anchor]! + edges[anchor + 1]!) / 2);
        ctx.fillStyle = alpha(p.sun, 0.9);
        ctx.beginPath();
        ctx.moveTo(gx, burrow + thick * 0.72);
        ctx.lineTo(gx - 5, burrow + thick * 0.72 + 8);
        ctx.lineTo(gx + 5, burrow + thick * 0.72 + 8);
        ctx.closePath();
        ctx.fill();

        label(ctx, `${clamp(moved, -99, 99).toFixed(1)} cm`, 14, 22, { color: p.ink, font: p.font, size: 18, weight: 700 });
        if (hint) {
          const sweep = (t * 0.5) % 1;
          const fx = X(edges[SEGMENTS]! - sweep * (edges[SEGMENTS]! - edges[0]!));
          ctx.fillStyle = alpha(p.paper, 0.9);
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(fx, burrow - thick * 0.2, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      },
    };
  },
};
