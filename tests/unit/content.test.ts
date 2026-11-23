import { describe, expect, it } from 'vitest';
import { evaluation, park, photoUrl, topics } from '../../src/content';
import { STRATA, validateTopic } from '../../src/content/types';
import { sims } from '../../src/sims';
import ui from '../../src/content/en/ui.json';

describe('topics', () => {
  it('has the eleven phenomena of the source study, in order', () => {
    expect(topics.map((t) => t.id)).toEqual([
      'lotus',
      'kite',
      'bee',
      'mushroom',
      'banyan',
      'gecko',
      'honeycomb',
      'earthworm',
      'jackfruit',
      'mist',
      'spider',
    ]);
    expect(new Set(topics.map((t) => t.order)).size).toBe(topics.length);
  });

  it.each(topics.map((t) => [t.id, t] as const))('%s is complete and consistent', (_id, topic) => {
    expect(() => validateTopic(topic)).not.toThrow();
    expect(sims[topic.play.sim], `simulation "${topic.play.sim}"`).toBeDefined();
    expect(STRATA).toContain(topic.stratum);
    if (topic.picture) expect(photoUrl(topic.picture.src), `photo ${topic.picture.src}`).toBeTruthy();
    for (const activity of topic.tryIt) {
      if (activity.picture) expect(photoUrl(activity.picture.src), `photo ${activity.picture.src}`).toBeTruthy();
    }
    expect(topic.quiz.length).toBeGreaterThanOrEqual(3);
    for (const source of topic.sources) {
      if (source.url) expect(() => new URL(source.url!)).not.toThrow();
      // tracking parameters do not belong in a citation
      expect(source.url ?? '').not.toMatch(/utm_|chatgpt/i);
    }
  });

  it('gives every simulation at least three things to find out, with unique ids', () => {
    for (const def of Object.values(sims)) {
      expect(def.discoveries.length).toBeGreaterThanOrEqual(3);
      expect(new Set(def.discoveries.map((d) => d.id)).size).toBe(def.discoveries.length);
    }
  });

  it('rejects a broken topic with a readable message', () => {
    const broken = { ...topics[0]!, wonder: { ...topics[0]!.wonder, answer: 'nope' } };
    expect(() => validateTopic(broken)).toThrow(/Content error in topic "lotus".*answer "nope"/);
    expect(() => validateTopic({ ...topics[0]!, id: 'Has Spaces' })).toThrow(/id must be/);
  });
});

describe('park', () => {
  it('has one trail stop for every topic, inside the map bounds', () => {
    expect(park.spots.map((s) => s.topic).sort()).toEqual(topics.map((t) => t.id).sort());
    const [[south, west], [north, east]] = park.bounds;
    for (const s of park.spots) {
      expect(s.lat).toBeGreaterThan(south);
      expect(s.lat).toBeLessThan(north);
      expect(s.lon).toBeGreaterThan(west);
      expect(s.lon).toBeLessThan(east);
      expect(s.radius).toBeGreaterThan(0);
    }
  });
});

describe('evaluation instruments', () => {
  it('has one knowledge item per topic, each with its answer among the choices', () => {
    expect(evaluation.knowledge.map((k) => k.topic).sort()).toEqual(topics.map((t) => t.id).sort());
    for (const item of evaluation.knowledge) {
      expect(item.choices.map((c) => c.id)).toContain(item.answer);
      expect(item.choices.length).toBe(4);
    }
  });

  it('uses the standard ten-item usability scale', () => {
    expect(evaluation.sus).toHaveLength(10);
    expect(evaluation.sus.map((s) => s.id)).toEqual(Array.from({ length: 10 }, (_, i) => `sus${i + 1}`));
  });
});

describe('interface text', () => {
  it('has no empty strings', () => {
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') expect(node.trim(), path).not.toBe('');
      else if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}[${i}]`));
      else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
    };
    walk(ui, 'ui');
  });
});

describe('third-party notices', () => {
  it('names every library that ships in the app, at its installed version', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    // Vitest runs from the project root.
    const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
    const notices = read('public/THIRD-PARTY-NOTICES.txt');
    const { dependencies } = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    for (const name of Object.keys(dependencies)) {
      const { version } = JSON.parse(read(`node_modules/${name}/package.json`)) as { version: string };
      // If this fails, the dependencies changed: run `npm run notices`.
      expect(notices, `${name} ${version}`).toContain(`${name} ${version}`);
    }
  });
});
