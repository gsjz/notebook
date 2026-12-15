// Exercise real navigation and scoring controls with a disposable worksheet and no live API calls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { baseUrl, apiUrl } = require('./urls.cjs');

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 840 } });
  page.setDefaultTimeout(8000);
  const start = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  const entries = ['alpha', 'beta', 'gamma'].map((word, i) => ({
    category: i === 1 ? 'two' : 'one', word, file: word + '.json',
  }));
  const reviewed = new Set(['alpha.json']);
  const scores = [];
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', dialog => dialog.accept());
  await page.route('**/sheets/words.json', route => route.fulfill({
    json: { [start]: entries.map(({ category, word }) => ({
      href: '/?cat=' + category + '&word=' + word, sentence: 'Example for ' + word,
    })) },
  }));
  await page.route('**/api/**', route => {
    const request = route.request();
    const reply = json => route.fulfill({ json });
    if (new URL(request.url()).pathname === '/knotodo/api/boards') {
      return reply({ items: [{ week_start: start, plan_url: '/plan/', print_url: '/sheets/print.html' }] });
    }
    const { pathname, searchParams } = apiUrl(request);
    if (pathname === '/api/vocabulary/pack') {
      return reply({ items: entries.map(item => ({ ...item, reviewed: reviewed.has(item.file) })) });
    }
    if (pathname === '/api/vocabulary/categories') return reply({ categories: ['one', 'two'] });
    if (pathname === '/api/vocabulary/list') {
      return reply({ entries: entries.filter(e => e.category === searchParams.get('category')) });
    }
    if (pathname.startsWith('/api/vocabulary/detail/')) {
      const word = pathname.split('/').pop().replace(/\.json$/, '');
      const entry = entries.find(e => e.word === word && e.category === searchParams.get('category'));
      return entry ? reply({ ...entry, data: { word, reviews: [] } }) : route.fulfill({ status: 404 });
    }
    if (pathname === '/api/review/recommend') return reply({ recommended: entries[0], alternatives: entries.slice(1) });
    if (pathname === '/api/review/suggest') {
      const { category, filename, score } = request.postDataJSON();
      scores.push([category, filename, score]);
      if (scores.length === 1) return route.fulfill({ status: 503, json: { detail: 'Test failure' } });
      reviewed.add(filename);
      return reply({ status: 'success' });
    }
    if (request.method() !== 'GET') errors.push(pathname);
    return reply({ items: [], tasks: [], graph: { nodes: [], edges: [] } });
  });
  const visible = word => page.locator('.vocab-review-hero-title', { hasText: word }).waitFor();
  const score = page.locator('.vocab-queue-score-button').first();
  const progress = page.locator('.week-pack-progress');
  const expand = async () => {
    if (width < 1180) await page.locator('.vocab-queue-mobile-sheet-toggle').click();
  };
  await page.goto(baseUrl + '/?tab=vocabulary', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: '本周词包', exact: true }).click();
  await visible('beta');
  assert.equal(await page.locator('.week-exercise p').textContent(), 'Example for beta');
  assert.deepEqual(scores, []);
  await score.click();
  await page.waitForFunction(() => !document.querySelector('.vocab-queue-score-button').disabled);
  assert.match(await progress.textContent(), /1 \/ 3/);
  await visible('beta');
  await score.click();
  await visible('gamma');
  await score.click();
  await page.waitForFunction(() => document.querySelector('.week-pack-progress')?.textContent.includes('已完成'));
  await visible('gamma');
  assert.deepEqual(scores, [['two', 'beta.json', 0], ['two', 'beta.json', 0], ['one', 'gamma.json', 0]]);
  await page.reload();
  await visible('gamma');
  await expand();
  assert.match(await progress.textContent(), /3 \/ 3/);
  await page.getByRole('button', { name: '退出本周词包' }).click();
  await page.locator('.vocab-queue-tab.is-active').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('review'), false);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1440, 390]) await check(browser, width);
    console.log('Weekly pack checks passed on desktop and mobile.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
