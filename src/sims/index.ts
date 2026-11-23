import type { SimDef } from './engine';
import { lotus } from './lotus';
import { kite } from './kite';
import { wing } from './wing';
import { spore } from './spore';
import { xylem } from './xylem';
import { gecko } from './gecko';
import { comb } from './comb';
import { worm } from './worm';
import { jackfruit } from './jackfruit';
import { tyndall } from './tyndall';
import { spider } from './spider';

/** Every simulation, by the id that topic files use in `play.sim`. */
export const sims: Record<string, SimDef> = Object.fromEntries(
  [lotus, kite, wing, spore, xylem, gecko, comb, worm, jackfruit, tyndall, spider].map((s) => [s.id, s]),
);

export const getSim = (id: string): SimDef | undefined => sims[id];
