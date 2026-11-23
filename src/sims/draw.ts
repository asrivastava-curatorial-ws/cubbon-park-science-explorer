/** Small drawing and maths helpers shared by the simulations. */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Move `current` towards `target` at `rate` per second. */
export const approach = (current: number, target: number, rate: number, dt: number) => {
  const step = rate * dt;
  return Math.abs(target - current) <= step ? target : current + Math.sign(target - current) * step;
};

/** Deterministic pseudo-random numbers, so a simulation looks the same every time. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** '#rrggbb' or '#rgb' with an alpha, as an rgba() string. */
export function alpha(hex: string, a: number): string {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1)})`;
}

/** Blend two '#rrggbb' colours. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.trim().replace('#', '').slice(0, 6), 16);
  const pb = parseInt(b.trim().replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(pa) || Number.isNaN(pb)) return a;
  const ch = (shift: number) => Math.round(lerp((pa >> shift) & 255, (pb >> shift) & 255, t));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export interface LabelOptions {
  color: string;
  font: string;
  size?: number;
  weight?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** Paint a rounded plate behind the text in this colour */
  plate?: string;
  maxWidth?: number;
}

export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, o: LabelOptions) {
  const size = o.size ?? 13;
  ctx.save();
  ctx.font = `${o.weight ?? 600} ${size}px ${o.font}`;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'middle';
  if (o.plate) {
    const w = Math.min(ctx.measureText(text).width, o.maxWidth ?? Infinity);
    const padX = 6;
    const h = size + 8;
    const left = ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w : x;
    ctx.fillStyle = o.plate;
    roundRect(ctx, left - padX, y - h / 2, w + padX * 2, h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = o.color;
  if (o.maxWidth) ctx.fillText(text, x, y, o.maxWidth);
  else ctx.fillText(text, x, y);
  ctx.restore();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function arrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2,
  head = 7,
) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(ang) * head * 0.6, y2 - Math.sin(ang) * head * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - Math.cos(ang - 0.45) * head, y2 - Math.sin(ang - 0.45) * head);
  ctx.lineTo(x2 - Math.cos(ang + 0.45) * head, y2 - Math.sin(ang + 0.45) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A circular magnifier inset. Calls `inside` with the context clipped to the lens. */
export function loupe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  ring: string,
  fill: string,
  inside: () => void,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.clip();
  inside();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.lineWidth = 3;
  ctx.strokeStyle = ring;
  ctx.stroke();
  ctx.restore();
}
