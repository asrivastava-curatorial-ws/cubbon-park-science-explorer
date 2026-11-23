/**
 * Simulation contract. Each simulation is a plain TypeScript module that draws
 * on a 2D canvas and knows nothing about the UI framework. The <SimStage>
 * component (src/components/SimStage.tsx) supplies the canvas, the frame loop,
 * touch input, the controls built from `params`, and the list of discoveries.
 *
 * To add a simulation: write a module that exports a SimDef, register it in
 * src/sims/index.ts, and point a topic's `play.sim` at its id.
 */

export interface Palette {
  bg: string;
  paper: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  canopy: string;
  leaf: string;
  earth: string;
  sun: string;
  pond: string;
  pondSoft: string;
  sky: string;
  skyLow: string;
  tree: string;
  treeDeep: string;
  bark: string;
  barkDeep: string;
  grass: string;
  soil: string;
  soilDeep: string;
  dark: boolean;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--mist', '#f3f6f1'),
    paper: v('--paper', '#ffffff'),
    ink: v('--ink', '#10261c'),
    ink2: v('--ink-2', '#3a4f44'),
    ink3: v('--ink-3', '#586b61'),
    line: v('--line', '#d3dcd2'),
    canopy: v('--canopy', '#1b6b43'),
    leaf: v('--leaf', '#dcebdc'),
    earth: v('--earth', '#a5311f'),
    sun: v('--sun', '#f0b211'),
    pond: v('--pond', '#156f86'),
    pondSoft: v('--pond-soft', '#d6eaee'),
    sky: v('--sky-top', '#cfe3ea'),
    skyLow: v('--sky-low', '#eaf2ec'),
    tree: v('--tree-1', '#2f7d4f'),
    treeDeep: v('--tree-3', '#134f31'),
    bark: v('--bark', '#6b4a35'),
    barkDeep: v('--bark-deep', '#4e3525'),
    grass: v('--grass', '#7fb069'),
    soil: v('--soil', '#8e3a26'),
    soilDeep: v('--soil-deep', '#6f2b1c'),
    dark: document.documentElement.dataset.theme !== 'park',
    font: getComputedStyle(document.body).fontFamily || 'sans-serif',
  };
}

export type ParamValue = number | string | boolean;

export type ParamDef =
  | {
      key: string;
      kind: 'range';
      label: string;
      min: number;
      max: number;
      step: number;
      value: number;
      /** Turns the raw value into what is shown beside the slider */
      format?: (v: number) => string;
    }
  | { key: string; kind: 'choice'; label: string; options: { value: string; label: string }[]; value: string }
  | { key: string; kind: 'toggle'; label: string; value: boolean }
  /** A button: calls instance.action(key) */
  | { key: string; kind: 'action'; label: string }
  /** A press-and-hold button: calls instance.hold(key, true/false) */
  | { key: string; kind: 'hold'; label: string };

export interface DiscoveryDef {
  id: string;
  /** What the visitor found out, shown once earned */
  label: string;
  /** A nudge shown before it is earned */
  hint: string;
}

export interface SimPointer {
  type: 'down' | 'move' | 'up';
  x: number;
  y: number;
  id: number;
}

export interface SimHost {
  /** Canvas size in CSS pixels. Read these every frame; they change on rotation. */
  readonly w: number;
  readonly h: number;
  readonly palette: Palette;
  /** True when the visitor asked for reduced motion */
  readonly reduced: boolean;
  get<T extends ParamValue>(key: string): T;
  /** Change a control from inside the simulation (the slider moves too) */
  set(key: string, value: ParamValue): void;
  discover(id: string): void;
  /** One line of plain-language status, also read out by screen readers */
  readout(text: string): void;
}

export interface SimInstance {
  /** Draw one frame. `dt` is seconds since the last frame (capped), `t` is seconds since start. */
  frame(ctx: CanvasRenderingContext2D, dt: number, t: number): void;
  pointer?(p: SimPointer): void;
  param?(key: string, value: ParamValue): void;
  action?(key: string): void;
  hold?(key: string, down: boolean): void;
  /** The canvas was resized or the theme changed. Simulations that only draw when something changes must redraw. */
  resize?(): void;
  dispose?(): void;
}

export interface SimDef {
  id: string;
  /** Canvas height divided by width */
  aspect: number;
  params: ParamDef[];
  discoveries: DiscoveryDef[];
  /**
   * How the canvas treats touch. 'none' (default when the simulation handles the pointer)
   * gives it every gesture; 'pan-y' lets a vertical swipe scroll the page, for
   * simulations that only need taps or sideways drags.
   */
  touch?: 'none' | 'pan-y';
  create(host: SimHost): SimInstance;
}
