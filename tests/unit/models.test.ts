import { describe, expect, it } from 'vitest';
import { surfaceFor } from '../../src/sims/lotus';
import { SINK_CIRCLE, updraft } from '../../src/sims/kite';
import { airyReflectance, brightWavelengths, cmf, colourName, cosInside, filmRGB, wingSweep } from '../../src/sims/color';
import { launchRange, outcomeFor } from '../../src/sims/spore';
import { capillaryRise, formatLength, tubeWidth } from '../../src/sims/xylem';
import { grip } from '../../src/sims/gecko';
import { cellsBuilt, WALL_PER_CELL } from '../../src/sims/comb';
import { layoutRings, nextAnchor, ringLength, ringWidth, SEGMENTS } from '../../src/sims/worm';
import { BRUISE, BURST, dropOutcome } from '../../src/sims/jackfruit';
import { sideGlow, transmission } from '../../src/sims/tyndall';
import { liftRatio } from '../../src/sims/spider';
import { approach } from '../../src/sims/draw';

describe('lotus: wetting model', () => {
  it('bare smooth surface is water-loving, smooth wax is mildly water-repelling', () => {
    expect(surfaceFor(false, 0).angle).toBeCloseTo(35, 0);
    expect(surfaceFor(true, 0).angle).toBeCloseTo(105, 0);
  });

  it('wax alone never reaches superhydrophobic; wax plus full roughness does', () => {
    expect(surfaceFor(true, 0).angle).toBeLessThan(150);
    const lotus = surfaceFor(true, 1);
    expect(lotus.state).toBe('cassie');
    expect(lotus.angle).toBeGreaterThan(150);
    expect(lotus.rollOff).toBeLessThan(5);
    expect(lotus.pickup).toBeGreaterThan(0.9);
  });

  it('roughness without wax makes the surface soak water up', () => {
    expect(surfaceFor(false, 1).state).toBe('wetting');
  });

  it('contact angle rises steadily with roughness on a waxy surface, with no jump at the Wenzel to Cassie switch', () => {
    let previous = surfaceFor(true, 0).angle;
    for (let b = 0.01; b <= 1.0001; b += 0.01) {
      const angle = surfaceFor(true, b).angle;
      expect(angle).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(angle - previous).toBeLessThan(4);
      previous = angle;
    }
  });
});

describe('kite: thermals', () => {
  it('a strong thermal out-climbs the sink rate at its core; a weak one does not', () => {
    expect(updraft(0, 150, 1)).toBeGreaterThan(SINK_CIRCLE);
    expect(updraft(0, 150, 0.2)).toBeLessThan(SINK_CIRCLE);
  });

  it('there is no lift far from a thermal or at the ceiling', () => {
    expect(updraft(300, 150, 1)).toBeLessThan(0.01);
    expect(updraft(0, 400, 1)).toBe(0);
  });
});

describe('thin-film colour', () => {
  it('a film of zero thickness reflects nothing', () => {
    expect(filmRGB(0, 1.33, 9)).toEqual([0, 0, 0]);
    expect(airyReflectance(0, 550, 1.33)).toBe(0);
  });

  it('reflectance peaks where 2 x path = (m + 1/2) x wavelength', () => {
    const path = 337.5; // second-order peak at 450 nm
    expect(brightWavelengths(path).some((l) => Math.abs(l - 450) < 1)).toBe(true);
    const peak = airyReflectance(path, 450, 1.56);
    expect(peak).toBeGreaterThan(airyReflectance(path, 430, 1.56));
    expect(peak).toBeGreaterThan(airyReflectance(path, 470, 1.56));
  });

  it('tilting shortens the path inside the film, shifting colour towards blue', () => {
    expect(cosInside(0, 1.56)).toBe(1);
    expect(cosInside(60, 1.56)).toBeLessThan(1);
    const straight = brightWavelengths(400 * cosInside(0, 1.56))[0]!;
    const tilted = brightWavelengths(400 * cosInside(60, 1.56))[0]!;
    expect(tilted).toBeLessThan(straight);
  });

  it('a 450 nm peak renders as a blue, and a 620 nm peak as a warm colour', () => {
    const [r, g, b] = filmRGB(112.5, 1.56, 4.5); // first-order peak at 450 nm
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
    const [r2, , b2] = filmRGB(465, 1.56, 4.5); // second-order peak at 620 nm
    expect(r2).toBeGreaterThan(b2);
  });

  it('the eye-response fit peaks in the green for brightness', () => {
    expect(cmf(555)[1]).toBeGreaterThan(cmf(450)[1]);
    expect(cmf(555)[1]).toBeGreaterThan(cmf(650)[1]);
    expect(colourName(470)).toBe('blue');
    expect(colourName(540)).toBe('green');
  });

  it('builds a closed gradient for the stamps', () => {
    const css = wingSweep();
    expect(css.startsWith('conic-gradient(')).toBe(true);
    const stops = css.match(/rgb\(\d+,\d+,\d+\)/g)!;
    expect(stops.length).toBe(17);
    expect(stops[0]).toBe(stops[stops.length - 1]);
  });
});

describe('spore launch', () => {
  it('needs a drop that is neither too small nor too big', () => {
    expect(outcomeFor(0.05)).toBe('short');
    expect(outcomeFor(0.3)).toBe('good');
    expect(outcomeFor(0.9)).toBe('far');
    expect(launchRange(0.6)).toBeGreaterThan(launchRange(0.3));
  });
});

describe('capillary rise (Jurin)', () => {
  it('matches the textbook value for a 1 mm tube', () => {
    expect(capillaryRise(1) * 1000).toBeCloseTo(29.7, 0);
  });

  it('is inversely proportional to tube width', () => {
    expect(capillaryRise(0.1) / capillaryRise(1)).toBeCloseTo(10, 6);
  });

  it('stays far below a 20 m treetop even in the thinnest tube on the slider', () => {
    expect(tubeWidth(0)).toBeCloseTo(2, 6);
    expect(tubeWidth(100)).toBeCloseTo(0.02, 6);
    expect(capillaryRise(tubeWidth(100))).toBeLessThan(2);
    expect(formatLength(0.297)).toBe('30 cm');
    expect(formatLength(1.48)).toBe('1.5 m');
  });
});

describe('gecko grip', () => {
  it('one blunt tip per hair cannot hold the gecko; split tips can', () => {
    expect(grip(1, 1)).toBeLessThan(1);
    expect(grip(1, 10)).toBeGreaterThan(1);
    expect(grip(1, 1000)).toBeGreaterThan(10);
  });

  it('there is no grip until the hairs are dragged into contact', () => {
    expect(grip(0, 1000)).toBe(0);
    expect(grip(0.5, 100)).toBeLessThan(grip(1, 100));
  });
});

describe('honeycomb', () => {
  it('uses the exact wall lengths for cells of unit area', () => {
    expect(WALL_PER_CELL.hex).toBeCloseTo(1.8612, 3);
    expect(WALL_PER_CELL.sq).toBe(2);
    expect(WALL_PER_CELL.tri).toBeCloseTo(2.2795, 3);
    expect(WALL_PER_CELL.circ).toBeCloseTo(3.5449, 3);
  });

  it('hexagons always build at least as many cells as any other shape', () => {
    for (let wax = 20; wax <= 100; wax += 5) {
      const hex = cellsBuilt('hex', wax);
      expect(hex).toBeGreaterThanOrEqual(cellsBuilt('sq', wax));
      expect(cellsBuilt('sq', wax)).toBeGreaterThanOrEqual(cellsBuilt('tri', wax));
      expect(cellsBuilt('tri', wax)).toBeGreaterThan(cellsBuilt('circ', wax));
    }
    expect(cellsBuilt('hex', 60)).toBe(32);
  });
});

describe('earthworm', () => {
  it('a ring keeps its volume as it changes shape', () => {
    for (const a of [0, 0.15, 0.5, 1]) expect(ringLength(a) * ringWidth(a) ** 2).toBeCloseTo(1, 9);
    expect(ringLength(1)).toBeGreaterThan(ringLength(0));
    expect(ringWidth(1)).toBeLessThan(ringWidth(0));
  });

  function sweep(direction: 'head-to-tail' | 'tail-to-head'): number {
    const rest = 0.15;
    const a = new Array<number>(SEGMENTS).fill(rest);
    let anchor = 0;
    let anchorX = 0;
    let edges = layoutRings(a, anchor, anchorX);
    const start = edges[SEGMENTS]!;
    const dt = 1 / 60;
    for (let pass = 0; pass < 3; pass++) {
      for (let step = 0; step <= 400; step++) {
        const k = step / 400;
        const wave = direction === 'head-to-tail' ? SEGMENTS + 2 - k * (SEGMENTS + 6) : -3 + k * (SEGMENTS + 6);
        for (let i = 0; i < SEGMENTS; i++) {
          const target = Math.abs(i - wave) < 1.6 ? 1 : rest;
          a[i] = approach(a[i]!, target, target > a[i]! ? 7 : 3.5, dt);
        }
        const grip = nextAnchor(a, anchor);
        if (grip !== anchor) {
          anchorX = (edges[grip]! + edges[grip + 1]!) / 2;
          anchor = grip;
        }
        edges = layoutRings(a, anchor, anchorX);
      }
    }
    return edges[SEGMENTS]! - start;
  }

  it('a wave of squeezing from head to tail moves the worm forward', () => {
    expect(sweep('head-to-tail')).toBeGreaterThan(2);
  });

  it('reversing the wave reverses the worm', () => {
    expect(sweep('tail-to-head')).toBeLessThan(-0.5);
  });
});

describe('jackfruit drop test', () => {
  it('reproduces the experiment: at 1 m the layered box protects and the random box does not', () => {
    expect(dropOutcome('layers', 1).result).toBe('safe');
    expect(dropOutcome('random', 1).result).not.toBe('safe');
    expect(dropOutcome('bare', 1).result).toBe('burst');
  });

  it('every design has a limit', () => {
    expect(dropOutcome('layers', 3).result).toBe('burst');
    expect(dropOutcome('layers', 1).peak).toBeLessThan(BRUISE);
    expect(dropOutcome('layers', 3).peak).toBeGreaterThanOrEqual(BURST);
  });

  it('never gets worse when dropped from lower', () => {
    const rank = { safe: 0, bruised: 1, burst: 2 };
    for (const packing of ['bare', 'random', 'layers'] as const) {
      let previous = 0;
      for (let h = 0.25; h <= 3; h += 0.25) {
        const now = rank[dropOutcome(packing, h).result];
        expect(now).toBeGreaterThanOrEqual(previous);
        previous = now;
      }
    }
  });

  it('conserves energy: the work done by the force equals the energy of the fall', () => {
    for (const packing of ['bare', 'random', 'layers'] as const) {
      for (const h of [0.5, 1, 1.75, 2.5]) {
        const { curve, energy } = dropOutcome(packing, h);
        let work = 0;
        for (let i = 1; i < curve.length - 1; i++) {
          work += ((curve[i]!.f + curve[i - 1]!.f) / 2) * (curve[i]!.x - curve[i - 1]!.x);
        }
        expect(work).toBeCloseTo(energy, 2);
      }
    }
  });
});

describe('tyndall', () => {
  it('clear water passes all the light and shows no beam', () => {
    expect(transmission(0)).toBe(1);
    expect(sideGlow(0, 0.5)).toBe(0);
  });

  it('more soap scatters more light out of the beam', () => {
    for (let n = 1; n <= 12; n++) expect(transmission(n)).toBeLessThan(transmission(n - 1));
    expect(sideGlow(4, 0.1)).toBeGreaterThan(sideGlow(4, 0.9));
  });
});

describe('spider ballooning', () => {
  it('a calm-day field cannot lift a spider even with all its silk out', () => {
    expect(liftRatio(30, 0.5, false)).toBeLessThan(1);
    expect(liftRatio(30, 0.5, true)).toBeLessThan(1);
  });

  it('a strong field can, with no breeze at all', () => {
    expect(liftRatio(30, 6, false)).toBeGreaterThan(1);
    expect(liftRatio(1, 6, false)).toBeLessThan(1);
  });
});
