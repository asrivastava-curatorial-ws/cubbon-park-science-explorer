/**
 * Thin-film interference colour, computed from physics.
 *
 * A thin transparent layer of refractive index n and thickness d, in air, seen
 * at an internal angle θt, reflects each wavelength λ with (Airy formula)
 *
 *     R(λ) = F·sin²(δ/2) / (1 + F·sin²(δ/2)),   δ = 4π·n·d·cos θt / λ
 *
 * where F = 4R₀/(1−R₀)² and R₀ = ((n−1)/(n+1))² is the reflectance of one surface.
 * The reflected spectrum is turned into a colour with the CIE 1931 colour-matching
 * functions, using the analytic fit of Wyman, Sloan & Shirley (2013).
 *
 * Used by the carpenter-bee simulation and by the iridescent passport stamps.
 */

function lobe(x: number, mu: number, s1: number, s2: number): number {
  const t = (x - mu) * (x < mu ? s1 : s2);
  return Math.exp(-0.5 * t * t);
}

/** CIE 1931 2° observer, analytic approximation. λ in nanometres. */
export function cmf(l: number): [number, number, number] {
  return [
    1.056 * lobe(l, 599.8, 0.0264, 0.0323) + 0.362 * lobe(l, 442.0, 0.0624, 0.0374) - 0.065 * lobe(l, 501.1, 0.049, 0.0382),
    0.821 * lobe(l, 568.8, 0.0213, 0.0247) + 0.286 * lobe(l, 530.9, 0.0613, 0.0322),
    1.217 * lobe(l, 437.0, 0.0845, 0.0278) + 0.681 * lobe(l, 459.0, 0.0385, 0.0725),
  ];
}

const L_MIN = 380;
const L_MAX = 780;
const L_STEP = 5;

// Colour-matching table and the white point of a flat (equal-energy) spectrum.
const TABLE: [number, number, number][] = [];
const WHITE = [0, 0, 0];
for (let l = L_MIN; l <= L_MAX; l += L_STEP) {
  const c = cmf(l);
  TABLE.push(c);
  WHITE[0]! += c[0];
  WHITE[1]! += c[1];
  WHITE[2]! += c[2];
}

export function airyReflectance(path: number, wavelength: number, n: number): number {
  const r0 = ((n - 1) / (n + 1)) ** 2;
  const F = (4 * r0) / (1 - r0) ** 2;
  const s = Math.sin((2 * Math.PI * path) / wavelength);
  return (F * s * s) / (1 + F * s * s);
}

const encode = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/**
 * sRGB colour (0..255) reflected by a film whose optical path n·d·cos θt is `path` nanometres.
 * `gain` lifts the result into a visible range: a real film reflects only a few percent.
 */
export function filmRGB(path: number, n: number, gain: number): [number, number, number] {
  let X = 0;
  let Y = 0;
  let Z = 0;
  let i = 0;
  for (let l = L_MIN; l <= L_MAX; l += L_STEP, i++) {
    const R = airyReflectance(path, l, n);
    const c = TABLE[i]!;
    X += R * c[0];
    Y += R * c[1];
    Z += R * c[2];
  }
  // Normalise so a flat spectrum maps to the sRGB (D65) white point.
  X = (X / WHITE[0]!) * 0.9505;
  Y = Y / WHITE[1]!;
  Z = (Z / WHITE[2]!) * 1.089;
  let r = (3.2406 * X - 1.5372 * Y - 0.4986 * Z) * gain;
  let g = (-0.9689 * X + 1.8758 * Y + 0.0415 * Z) * gain;
  let b = (0.0557 * X - 0.204 * Y + 1.057 * Z) * gain;
  r = Math.max(0, r);
  g = Math.max(0, g);
  b = Math.max(0, b);
  const peak = Math.max(r, g, b);
  if (peak > 1) {
    r /= peak;
    g /= peak;
    b /= peak;
  }
  return [Math.round(encode(r) * 255), Math.round(encode(g) * 255), Math.round(encode(b) * 255)];
}

export interface FilmLUT {
  n: number;
  /** Colour for an optical path in nanometres */
  at(path: number): [number, number, number];
}

const PATH_MAX = 1800;
const PATH_STEP = 3;

/** Precomputed colours for one refractive index, so a simulation can shade thousands of cells per frame. */
export function filmLUT(n: number): FilmLUT {
  const r0 = ((n - 1) / (n + 1)) ** 2;
  const F = (4 * r0) / (1 - r0) ** 2;
  const gain = 0.8 / (F / (1 + F));
  const size = Math.floor(PATH_MAX / PATH_STEP) + 1;
  const data = new Uint8Array(size * 3);
  for (let i = 0; i < size; i++) {
    const [r, g, b] = filmRGB(i * PATH_STEP, n, gain);
    data[i * 3] = r;
    data[i * 3 + 1] = g;
    data[i * 3 + 2] = b;
  }
  return {
    n,
    at(path: number) {
      const i = Math.max(0, Math.min(size - 1, Math.round(path / PATH_STEP))) * 3;
      return [data[i]!, data[i + 1]!, data[i + 2]!];
    },
  };
}

/** cos of the angle inside the film, from the viewing angle in air (Snell's law). */
export function cosInside(angleDeg: number, n: number): number {
  const s = Math.sin((angleDeg * Math.PI) / 180) / n;
  return Math.sqrt(1 - s * s);
}

/**
 * Visible wavelengths that a film reflects most strongly.
 * Constructive interference: 2·path = (m + ½)·λ, so λ = 4·path / (2m + 1).
 */
export function brightWavelengths(path: number): number[] {
  const out: number[] = [];
  for (let m = 0; m < 12; m++) {
    const l = (4 * path) / (2 * m + 1);
    if (l < 400) break;
    if (l <= 700) out.push(l);
  }
  return out;
}

export function colourName(l: number): string {
  if (l < 450) return 'violet';
  if (l < 495) return 'blue';
  if (l < 570) return 'green';
  if (l < 590) return 'yellow';
  if (l < 620) return 'orange';
  return 'red';
}

/**
 * A CSS conic gradient running through the colours a chitin layer shows as it
 * thickens. Used as the ring on completed passport stamps: the one decorative
 * flourish in the app, and it is real physics.
 */
export function wingSweep(): string {
  const lut = filmLUT(1.56);
  const stops: string[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    // out and back, so the gradient closes on itself without a seam
    const k = i <= steps / 2 ? i / (steps / 2) : (steps - i) / (steps / 2);
    const [r, g, b] = lut.at(285 + k * 215);
    stops.push(`rgb(${r},${g},${b}) ${Math.round((i / steps) * 100)}%`);
  }
  return `conic-gradient(from 200deg, ${stops.join(', ')})`;
}
