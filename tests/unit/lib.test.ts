import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { evaluation } from '../../src/content';
import { parseRoute } from '../../src/lib/router';
import { dayPart, distance, nextWalk, thirdSaturday } from '../../src/lib/time';
import { t } from '../../src/lib/i18n';
import { uid } from '../../src/lib/persist';
import {
  buildExport,
  joinStudy,
  logEvent,
  normalisedGain,
  research,
  saveFeedback,
  saveTest,
  scoreTest,
  summaryRow,
  susScore,
  toCSV,
  withdraw,
} from '../../src/lib/research';
import { entries, exportJournal, loadJournal, newEntry, saveEntry, deleteEntry } from '../../src/lib/journal';
import { badges, patchProgress, progress, resetProgress, stampCount, topicProgress, totals } from '../../src/lib/store';

describe('router', () => {
  it('parses path, parts and query from the hash', () => {
    expect(parseRoute('')).toEqual({ path: '/', parts: [], query: {} });
    expect(parseRoute('#/topic/bee?stage=play')).toEqual({ path: '/topic/bee', parts: ['topic', 'bee'], query: { stage: 'play' } });
    expect(parseRoute('#/journal/AB12/edit').parts).toEqual(['journal', 'AB12', 'edit']);
  });
});

describe('walk dates', () => {
  it('finds the third Saturday of a month', () => {
    expect(thirdSaturday(2026, 10).toDateString()).toBe('Sat Nov 21 2026');
    expect(thirdSaturday(2026, 11).toDateString()).toBe('Sat Dec 19 2026');
    expect(thirdSaturday(2027, 4).toDateString()).toBe('Sat May 15 2027'); // month that starts on a Saturday
  });

  it('gives the next walk, counting today, and rolls over the year', () => {
    expect(nextWalk(new Date(2026, 10, 23)).toDateString()).toBe('Sat Dec 19 2026');
    expect(nextWalk(new Date(2026, 10, 21, 18)).toDateString()).toBe('Sat Nov 21 2026');
    expect(nextWalk(new Date(2026, 11, 20)).toDateString()).toBe('Sat Jan 16 2027');
  });

  it('names the part of the day', () => {
    expect(dayPart(new Date(2026, 0, 1, 6, 30))).toBe('dawn');
    expect(dayPart(new Date(2026, 0, 1, 12))).toBe('midday');
    expect(dayPart(new Date(2026, 0, 1, 22))).toBe('evening');
  });

  it('measures distance on the ground', () => {
    // one thousandth of a degree of latitude is about 111 m
    expect(distance(12.975, 77.596, 12.976, 77.596)).toBeGreaterThan(110);
    expect(distance(12.975, 77.596, 12.976, 77.596)).toBeLessThan(112);
  });
});

describe('interface text', () => {
  it('fills in variables and leaves unknown ones visible', () => {
    expect(t('map.stop', { n: 3 })).toBe('Stop 3');
    expect(t('common.of', { a: 1 })).toBe('1 of {b}');
  });

  it('makes participant codes without look-alike characters', () => {
    const code = uid(200);
    expect(code).toHaveLength(200);
    expect(code).not.toMatch(/[01OI]/);
  });
});

describe('progress and badges', () => {
  it('builds a stamp from four parts and awards badges from totals', () => {
    resetProgress();
    expect(stampCount(topicProgress('lotus'))).toBe(0);
    patchProgress('lotus', (p) => ({ ...p, found: 1, discoveries: ['bead'], tried: ['leaves'] }));
    expect(stampCount(topicProgress('lotus'))).toBe(3);
    patchProgress('lotus', (p) => ({ ...p, quiz: { answers: {}, score: 3, total: 3, at: 1 } }));
    expect(stampCount(topicProgress('lotus'))).toBe(4);
    expect(totals.value.complete).toBe(1);
    expect(badges.value.find((b) => b.id === 'first')?.earned).toBe(true);
    expect(badges.value.find((b) => b.id === 'half')?.earned).toBe(false);
    resetProgress();
    expect(progress.value).toEqual({});
  });
});

describe('research scoring', () => {
  it('scores the System Usability Scale the standard way', () => {
    const all = (v: number) => Object.fromEntries(evaluation.sus.map((s) => [s.id, v]));
    expect(susScore(all(3))).toBe(50);
    const best = Object.fromEntries(evaluation.sus.map((s, i) => [s.id, i % 2 === 0 ? 5 : 1]));
    const worst = Object.fromEntries(evaluation.sus.map((s, i) => [s.id, i % 2 === 0 ? 1 : 5]));
    expect(susScore(best)).toBe(100);
    expect(susScore(worst)).toBe(0);
    expect(susScore({ sus1: 4 })).toBeNull();
    expect(susScore(undefined)).toBeNull();
  });

  it('scores the knowledge test and treats "I don\'t know" as not correct', () => {
    const right = Object.fromEntries(evaluation.knowledge.map((k) => [k.id, k.answer]));
    expect(scoreTest(right)).toEqual({ score: 11, total: 11 });
    expect(scoreTest({ ...right, 'k-lotus': 'dont-know' }).score).toBe(10);
    expect(scoreTest({}).score).toBe(0);
  });

  it('computes normalised gain', () => {
    expect(normalisedGain(4, 8, 11)).toBeCloseTo(4 / 7, 9);
    expect(normalisedGain(11, 11, 11)).toBeNull();
    expect(normalisedGain(6, 4, 11)).toBeLessThan(0);
  });

  it('writes CSV that survives commas, quotes and line breaks', () => {
    const csv = toCSV([{ a: 'plain', b: 'has, comma', c: 'say "hi"', d: 'two\nlines', e: null }]);
    expect(csv).toBe('a,b,c,d,e\r\nplain,"has, comma","say ""hi""","two\nlines",\r\n');
  });

  it('summarises a participant in one row', () => {
    const state = {
      enrolled: true,
      code: 'ABC234',
      joinedAt: Date.UTC(2026, 10, 21, 3),
      profile: { age: '18 to 30' },
      pre: { answers: { 'k-lotus': 'a' }, score: 4, total: 11, at: 1 },
      post: { answers: { 'k-lotus': 'b' }, score: 9, total: 11, at: 2 },
      sus: Object.fromEntries(evaluation.sus.map((s) => [s.id, 3])),
    };
    const prog = { lotus: { found: 5, discoveries: ['bead', 'clean'], tried: ['leaves'], stages: ['spot', 'play'], prediction: { choice: 'bead', correct: true, at: 3 } } };
    const events = [
      { t: 1, type: 'session_start' },
      { t: 2, type: 'sim_close', seconds: 40 },
      { t: 3, type: 'session_end', seconds: 300 },
    ];
    const row = summaryRow(state, prog, events, 2, '0.1.0');
    expect(row).toMatchObject({
      participant: 'ABC234',
      age_group: '18 to 30',
      pre_score: 4,
      post_score: 9,
      gain: 5,
      'pre_k-lotus': 'a',
      'post_k-lotus': 'b',
      sus_score: 50,
      topics_opened: 1,
      topics_found: 1,
      predictions_correct: 1,
      sim_discoveries: 2,
      activities_tried: 1,
      journal_entries: 2,
      sessions: 1,
      active_seconds: 300,
      sim_seconds: 40,
      events: 3,
    });
    expect(row.normalised_gain).toBeCloseTo(5 / 7, 3);
  });
});

describe('research flow, end to end in memory', () => {
  it('records nothing before joining, and exports a zip with three tables after', async () => {
    await withdraw();
    logEvent('view', { path: '/' });
    expect(research.value.enrolled).toBe(false);

    joinStudy();
    expect(research.value.code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    logEvent('view', { path: '/topic/lotus' });
    saveTest('pre', { 'k-lotus': 'b' });
    saveTest('post', Object.fromEntries(evaluation.knowledge.map((k) => [k.id, k.answer])));
    saveFeedback(Object.fromEntries(evaluation.sus.map((s) => [s.id, 4])), { 'exp-notice': 5 }, '  liked it, "a lot"  ');
    await new Promise((r) => setTimeout(r, 30)); // let the log writes land

    const file = await buildExport('0.1.0');
    expect(file.name).toBe(`cubbon-science-${research.value.code}.zip`);
    const zip = unzipSync(new Uint8Array(await file.blob.arrayBuffer()));
    expect(Object.keys(zip).sort()).toEqual(['README.txt', 'data.json', 'events.csv', 'summary.csv']);

    const summary = strFromU8(zip['summary.csv']!).trim().split('\r\n');
    expect(summary).toHaveLength(2);
    const header = summary[0]!.split(',');
    expect(header).toContain('pre_score');
    expect(header).toContain('sus_score');
    expect(summary[1]).toContain('"liked it, ""a lot"""');

    const events = strFromU8(zip['events.csv']!).trim().split('\r\n');
    expect(events[0]).toBe('participant,time,t_ms,type,topic,stage,sim,item,choice,correct,value,score,seconds,path');
    expect(events.some((line) => line.includes(',view,') && line.endsWith('/topic/lotus'))).toBe(true);
    expect(events.some((line) => line.endsWith(',/'))).toBe(false); // the view before joining was not recorded

    const data = JSON.parse(strFromU8(zip['data.json']!));
    expect(data.state.pre.score).toBe(1);
    expect(data.state.post.score).toBe(11);
    expect(JSON.stringify(data)).not.toMatch(/lat|lon/i);

    await withdraw();
    expect(research.value.enrolled).toBe(false);
  });
});

describe('journal', () => {
  it('saves, lists newest first, exports and deletes', async () => {
    await loadJournal();
    const first = { ...newEntry('bee'), note: 'blue wings', createdAt: 1000 };
    const second = { ...newEntry(), note: 'something else', createdAt: 2000, photo: new Uint8Array([1, 2, 3]).buffer, photoType: 'image/jpeg' };
    await saveEntry(first);
    await saveEntry(second);
    expect(entries.value.map((e) => e.note)).toEqual(['something else', 'blue wings']);

    await loadJournal(); // survives a reload
    expect(entries.value).toHaveLength(2);

    const file = await exportJournal();
    const zip = unzipSync(new Uint8Array(await file.blob.arrayBuffer()));
    const listed = JSON.parse(strFromU8(zip['entries.json']!));
    expect(listed).toHaveLength(2);
    expect(listed[0].photo).toBe(`photos/${second.id}.jpg`);
    expect([...zip[`photos/${second.id}.jpg`]!]).toEqual([1, 2, 3]);

    await deleteEntry(first.id);
    await deleteEntry(second.id);
    expect(entries.value).toHaveLength(0);
  });
});
