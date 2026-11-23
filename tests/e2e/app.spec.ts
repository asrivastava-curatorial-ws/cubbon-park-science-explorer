import { expect, test, type Page } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { readFile } from 'node:fs/promises';

/** Start past the welcome sheet, with a clean device. */
async function fresh(page: Page, route = '/') {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      localStorage.setItem('scp.v1.settings', JSON.stringify({ welcomed: true, theme: 'park' }));
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto(`/#${route}`);
  await page.waitForSelector('.app');
}

/** Split one CSV line, honouring quoted cells. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const found = (page: Page) => page.locator('.finds__count');
const earned = (page: Page) => page.locator('.find--got');

test('first run shows the welcome, then the park with all eleven discoveries', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('dialog')).toContainText('Eleven things to notice in Cubbon Park');
  await page.getByRole('button', { name: 'Start exploring' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.specimen')).toHaveCount(11);
  for (const band of ['Sky', 'Canopy', 'Trunk', 'Ground', 'Soil']) {
    await expect(page.getByRole('heading', { name: band, exact: true })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0); // not shown twice
  expect(problems).toEqual([]);
});

test('a visitor can complete a discovery and earn its stamp', async ({ page }) => {
  await fresh(page);
  await page.getByRole('link', { name: /Lotus leaf/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The leaf that never gets wet');

  // Spot
  await page.getByRole('button', { name: 'I found it' }).click();
  await expect(page.getByRole('button', { name: /^Found on/ })).toBeVisible();

  // Predict: locked once made
  await page.getByRole('button', { name: 'Next: Predict' }).click();
  await page.getByRole('radio', { name: 'Soaks into the leaf' }).click();
  await page.getByRole('button', { name: 'Lock in my prediction' }).click();
  await expect(page.getByRole('radio', { name: 'Soaks into the leaf' })).toBeDisabled();

  // Play: build a lotus-like surface and drop water on it
  await page.getByRole('button', { name: 'Test it in Play' }).click();
  await page.getByRole('switch', { name: 'Wax coating' }).click();
  await page.getByRole('slider', { name: 'Tiny bumps' }).fill('100');
  await expect(page.locator('.sim__status')).toContainText('Superhydrophobic');
  const canvas = page.locator('.sim__canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await expect(earned(page)).toHaveCount(1);
  await expect(page.locator('.toast')).toContainText('You found out');

  // Try it
  await page.getByRole('button', { name: 'Next: Try it' }).click();
  await page.getByRole('button', { name: 'I tried this' }).click();
  await expect(page.getByRole('button', { name: 'Tried' })).toHaveAttribute('aria-pressed', 'true');

  // Why: the earlier prediction is checked honestly
  await page.getByRole('button', { name: 'Next: Why' }).click();
  await expect(page.locator('.recap')).toContainText('You predicted "Soaks into the leaf"');
  await page.getByRole('button', { name: 'Go deeper' }).click();
  await expect(page.locator('.prose')).toContainText('Cassie–Baxter');

  // Quiz
  await page.getByRole('button', { name: 'Next: Uses' }).click();
  await page.getByRole('button', { name: 'Next: Quiz' }).click();
  await page.getByRole('button', { name: 'Tiny bumps coated in wax, with air trapped between them' }).click();
  await page.getByRole('button', { name: 'more than 150°' }).click();
  await page.getByRole('button', { name: 'Dust cannot land on wax' }).click(); // one wrong on purpose
  await expect(page.locator('.quiz__result')).toContainText('You got 2 of 3');
  await expect(page.locator('.stage__done')).toBeVisible();

  // Passport
  await page.getByRole('link', { name: 'Passport' }).click();
  await expect(page.locator('.passport__sum')).toHaveText('1 of 11 spotted');
  await expect(page.getByRole('link', { name: 'Lotus leaf: 4 of 4 parts done' }).locator('.loupe--done')).toHaveCount(1);
  await expect(page.locator('.badge--earned')).toContainText(['First find']);

  // ...and it is still there after a restart
  await page.reload();
  await expect(page.locator('.passport__sum')).toHaveText('1 of 11 spotted');
});

test.describe('every simulation lets the visitor find something out', () => {
  test('kite: weak sun cannot lift a circling bird', async ({ page }) => {
    await fresh(page, '/topic/kite?stage=play');
    await page.getByRole('slider', { name: 'Sun strength' }).fill('0');
    await page.waitForTimeout(4200); // glide into the first thermal
    const hold = page.getByRole('button', { name: 'Hold to circle' });
    await hold.dispatchEvent('pointerdown');
    await expect(earned(page)).toHaveCount(1, { timeout: 8000 });
    await hold.dispatchEvent('pointerup');
    await expect(page.locator('.find--got')).toContainText('Weak sun means weak thermals');
  });

  test('bee wing: a very thin layer shows no colour, and pigment ignores the angle', async ({ page }) => {
    await fresh(page, '/topic/bee?stage=play');
    await expect(page.locator('.sim__status')).toContainText('strengthens');
    await page.getByRole('slider', { name: 'Layer thickness' }).fill('20');
    await expect(page.locator('.sim__status')).toContainText('too thin');
    await page.getByRole('slider', { name: 'Layer thickness' }).fill('220');
    await page.getByRole('slider', { name: 'Viewing angle' }).fill('60');
    await page.getByRole('switch', { name: 'Pigment only' }).click();
    await page.getByRole('slider', { name: 'Viewing angle' }).fill('20');
    await expect(found(page)).toHaveText('3 of 3 found');
  });

  test('mushroom: no launch in dry air; a medium drop frees the spore', async ({ page }) => {
    await fresh(page, '/topic/mushroom?stage=play');
    const canvas = page.locator('.sim__canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const press = async (ms: number) => {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(ms);
      await page.mouse.up();
    };
    await page.getByRole('switch', { name: 'Humid air' }).click();
    await press(1100);
    await expect(page.locator('.find--got')).toContainText(['No moisture, no launch']);
    await page.getByRole('switch', { name: 'Humid air' }).click();
    await press(500);
    await expect(page.locator('.sim__status')).toContainText('Just right', { timeout: 8000 });
    await expect(earned(page)).toHaveCount(2);
  });

  test('banyan: capillary rise falls short, transpiration reaches the top', async ({ page }) => {
    await fresh(page, '/topic/banyan?stage=play');
    await page.getByRole('slider', { name: 'Tube width' }).fill('100');
    await expect(page.locator('.sim__status')).toContainText('water climbs 1.5 m');
    await page.getByRole('switch', { name: 'Sun on the leaves' }).click();
    await expect(found(page)).toHaveText('3 of 3 found', { timeout: 8000 });
  });

  test('gecko: split tips hold, and peeling releases', async ({ page }) => {
    await fresh(page, '/topic/gecko?stage=play');
    await page.getByRole('button', { name: '10', exact: true }).click();
    const canvas = page.locator('.sim__canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const x = box.x + box.width * 0.6;
    await page.mouse.move(x, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(x, box.y + 40 + box.height * 0.3, { steps: 8 });
    await expect(page.locator('.sim__status')).toContainText('Holding', { timeout: 5000 });
    await expect(page.locator('.find--got')).toContainText(['Leaning hairs grip'], { timeout: 5000 });
    await page.mouse.move(x, box.y + 10, { steps: 8 });
    await page.mouse.up();
    await expect(earned(page)).toHaveCount(2);
  });

  test('honeycomb: hexagons store the most', async ({ page }) => {
    await fresh(page, '/topic/honeycomb?stage=play');
    for (const shape of ['Triangles', 'Circles', 'Hexagons']) await page.getByRole('button', { name: shape }).click();
    await expect(found(page)).toHaveText('3 of 3 found');
    await expect(page.locator('.sim__status')).toContainText('Hexagons: 32 cells of honey from 60 units of wax. That is 7% more than squares.');
  });

  test('earthworm: a wave of squeezing makes it crawl to the leaf', async ({ page }) => {
    await fresh(page, '/topic/earthworm?stage=play');
    const hold = page.getByRole('button', { name: 'Show me the wave' });
    await hold.dispatchEvent('pointerdown');
    await expect(page.locator('.find--got')).toContainText(['Squeezing a ring makes it long and thin', 'A wave of squeezing moves the worm forward'], { timeout: 25000 });
    await hold.dispatchEvent('pointerup');
    await expect(page.locator('.sim__status')).toContainText('It reached the leaf');
    // run the wave the other way and the worm backs away from the leaf
    const reverse = page.getByRole('button', { name: 'Run the wave backwards' });
    await reverse.dispatchEvent('pointerdown');
    await expect(found(page)).toHaveText('3 of 3 found', { timeout: 25000 });
    await expect(page.locator('.sim__status')).toContainText('It is going backwards');
    await reverse.dispatchEvent('pointerup');
  });

  test('jackfruit: layers protect where random packing fails', async ({ page }) => {
    await fresh(page, '/topic/jackfruit?stage=play');
    await page.getByRole('button', { name: 'Drop it' }).click();
    await expect(page.locator('.sim__status')).toContainText('Safe.', { timeout: 6000 });
    await page.getByRole('button', { name: 'Random (box B)' }).click();
    await page.getByRole('button', { name: 'Drop it' }).click();
    await expect(page.locator('.sim__status')).toContainText('Bruised.', { timeout: 6000 });
    await expect(earned(page)).toHaveCount(2);
  });

  test('morning rays: salt hides the beam, soap shows it', async ({ page }) => {
    await fresh(page, '/topic/mist?stage=play');
    await page.getByRole('button', { name: 'Add salt' }).click();
    await expect(page.locator('.sim__status')).toContainText('still invisible');
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Add a drop of soap' }).click();
    await expect(page.locator('.sim__status')).toContainText('23% of the light still reaches the screen');
    await expect(found(page)).toHaveText('3 of 3 found');
  });

  test('spider: lifts off on electricity alone, but not on a calm day', async ({ page }) => {
    await fresh(page, '/topic/spider?stage=play');
    await page.getByRole('slider', { name: 'Silk threads' }).fill('30');
    await page.getByRole('button', { name: 'Let go' }).click();
    await expect(page.locator('.sim__status')).toContainText('Not enough lift');
    await page.getByRole('slider', { name: 'Electric field in the air' }).fill('6');
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: 'Let go' }).click();
    await expect(found(page)).toHaveText('3 of 3 found');
  });
});

test('field journal: add a sighting with a photo, read it back, delete it', async ({ page }) => {
  await fresh(page, '/journal');
  await expect(page.getByRole('heading', { name: 'Your journal is empty' })).toBeVisible();
  await page.getByRole('link', { name: 'Add your first sighting' }).click();

  // a small real PNG stands in for the camera
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1b6b43';
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#f0b211';
    g.fillRect(200, 140, 240, 200);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByTestId('photo-library').setInputFiles({ name: 'bee.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.photo img')).toBeVisible();
  await page.getByLabel('What did you see?').selectOption('bee');
  await page.getByLabel('What did you notice?').fill('Wings went from blue to violet as it turned.');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.locator('.entry')).toHaveCount(1);
  await expect(page.locator('.entry')).toContainText('Carpenter bee');
  await page.reload(); // stored on the device, not just in memory
  await expect(page.locator('.entry__thumb img')).toBeVisible();

  await page.locator('.entry').click();
  await expect(page.locator('.entry-full__note')).toHaveText('Wings went from blue to violet as it turned.');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Your journal is empty' })).toBeVisible();
});

test('map: shows the trail and, with permission, where the visitor is', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 12.9753, longitude: 77.5961, accuracy: 12 });
  await fresh(page, '/map');
  await expect(page.locator('.map-pin')).toHaveCount(11);
  await expect(page.locator('.mf--trail')).toHaveCount(1);
  await page.getByRole('button', { name: 'Banyan' }).click();
  await expect(page.locator('.map__card')).toContainText('Stop 5: Banyan');
  await page.getByRole('button', { name: 'Show where I am' }).click();
  await expect(page.locator('.map__msg')).toHaveText('Accurate to about 12 m');
  await expect(page.locator('.map-me')).toHaveCount(1);
  await expect(page.locator('.map__dist')).toContainText('m from you');
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Water that climbs a tree');
});

test('map: explains itself when location is refused', async ({ page }) => {
  await fresh(page, '/map');
  await page.getByRole('button', { name: 'Show where I am' }).click();
  await expect(page.locator('.map__msg')).toContainText(/Location is switched off|not available/);
});

test('settings: theme, text size and reduced motion apply at once and persist', async ({ page }) => {
  await fresh(page, '/more/settings');
  await page.getByRole('radio', { name: 'GitHub dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'github');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 17, 23)');
  await page.getByRole('button', { name: 'Largest' }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale'))).toBe('1.3');
  await page.getByRole('switch', { name: /Reduce motion/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'github');
  await expect(page.getByRole('radio', { name: 'GitHub dark' })).toBeChecked();
});

test('about: credits the source study and carries the open-source licence texts', async ({ page }) => {
  await fresh(page, '/more/about');
  await expect(page.locator('cite')).toHaveText('Science in Nature: Research, Experimentation, and Documentation of Science in Cubbon Park');
  await expect(page.locator('.credits').first()).toContainText('Christina Shalom R');
  await page.getByText('Open-source licences').click();
  const notices = page.locator('.notices');
  await expect(notices).toContainText('Third-party notices for Science in Cubbon Park');
  for (const name of ['preact', 'leaflet', '@capacitor/core', 'fflate']) await expect(notices).toContainText(name);
  await expect(notices).toContainText('Permission is hereby granted, free of charge');
});

test('links to other sites are real links that open outside the app', async ({ page }) => {
  await fresh(page, '/topic/lotus?stage=why');
  await page.locator('summary', { hasText: 'Sources' }).click();
  const paper = page.locator('.sources a');
  await expect(paper).toHaveText('doi.org');
  await expect(paper).toHaveAttribute('href', 'https://doi.org/10.3762/bjnano.2.19');
  await expect(paper).toHaveAttribute('target', '_blank');
  await expect(paper).toHaveAttribute('rel', /noopener/);
  await page.goto('/#/more/walk');
  await expect(page.getByRole('link', { name: 'VITM website' })).toHaveAttribute('href', 'https://www.vismuseum.gov.in');
});

test('research: consent, tests before and after, usability survey, and an export the researcher can analyse', async ({ page }) => {
  await fresh(page, '/more/research');

  // nothing can be joined without both boxes ticked
  const join = page.getByRole('button', { name: 'Join the study' });
  await expect(join).toBeDisabled();
  await page.getByLabel(/I am 18 or older/).check();
  await page.getByLabel(/I understand what is recorded/).check();
  await join.click();
  const code = (await page.locator('.code__value').textContent())!;
  expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);

  const sitTest = async (answer: 'dont-know' | 'first') => {
    await page.getByRole('button', { name: 'Start' }).click();
    for (let i = 0; i < 11; i++) {
      await expect(page.locator('.hint').first()).toHaveText(`Question ${i + 1} of 11`);
      if (answer === 'dont-know') await page.getByRole('button', { name: "I don't know" }).click();
      else await page.locator('.choices .choice').first().click();
    }
  };

  // before
  await page.locator('.plan__step', { hasText: 'Before you explore' }).getByRole('link', { name: 'Start' }).click();
  await sitTest('dont-know');
  await expect(page.locator('.plan__step--done')).toContainText(['Before you explore']);

  // the "after" test stays locked until three discoveries have been opened
  await expect(page.locator('.plan__step', { hasText: 'After you explore' })).toContainText('Open at least 3 discoveries first');
  for (const id of ['lotus', 'bee', 'mist']) {
    await page.goto(`/#/topic/${id}`);
    await expect(page.locator('.hero h1')).toBeVisible();
    // the visit is recorded just after the screen paints; wait for it before moving on
    await expect.poll(() => page.evaluate(() => localStorage.getItem('scp.v1.progress') ?? '')).toContain(`"${id}"`);
  }
  await page.goto('/#/more/research');
  await page.locator('.plan__step', { hasText: 'After you explore' }).getByRole('link', { name: 'Start' }).click();
  await sitTest('first');

  // experience
  await page.locator('.plan__step', { hasText: 'Your experience' }).getByRole('link', { name: 'Start' }).click();
  const scales = page.locator('.likert');
  await expect(scales).toHaveCount(15);
  for (let i = 0; i < 15; i++) await scales.nth(i).getByRole('radio', { name: 'Agree', exact: true }).click();
  await page.getByLabel(/Anything else/).fill('Clear, and the bee wing is beautiful.');
  await page.getByRole('button', { name: 'Save my answers' }).click();

  // export
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Share my data file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`cubbon-science-${code}.zip`);
  const zip = unzipSync(new Uint8Array(await readFile((await file.path())!)));
  const [header, row] = strFromU8(zip['summary.csv']!).trim().split('\r\n');
  const summary = Object.fromEntries(cells(header!).map((k, i) => [k, cells(row!)[i]]));
  expect(summary.participant).toBe(code);
  expect(summary.pre_score).toBe('0'); // every answer was "I don't know"
  expect(Number(summary.post_score)).toBeGreaterThanOrEqual(0);
  expect(summary['pre_k-lotus']).toBe('dont-know');
  expect(summary.sus_score).toBe('50'); // "Agree" to all ten cancels out by design of the scale
  expect(summary.topics_opened).toBe('3');
  expect(summary.comment).toBe('Clear, and the bee wing is beautiful.');
  const events = strFromU8(zip['events.csv']!);
  expect(events).toContain(',stage,lotus,spot,');
  expect(events).not.toMatch(/12\.97|77\.59/); // no coordinates anywhere

  // leaving deletes the research data and nothing else
  await page.getByRole('button', { name: 'Leave the study and delete my research data' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Leave the study/ }).click();
  // the app deletes the data, then returns to More; wait for that before looking again
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('More');
  expect(await page.evaluate(() => localStorage.getItem('scp.v1.research'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('scp.v1.progress'))).toContain('"lotus"');
  await page.goto('/#/more/research');
  await expect(page.getByRole('button', { name: 'Join the study' })).toBeVisible();
});
