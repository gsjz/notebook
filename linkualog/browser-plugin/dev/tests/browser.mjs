// Deterministic browser checks. The userscript sees a YouTube URL, but all
// requests are handled in process. No YouTube login, API key or server needed.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const script = await readFile(new URL('../dist/linkualog.user.js', import.meta.url), 'utf8');
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

const pageHtml = `<!doctype html><html lang="en">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Example lesson - YouTube</title>
<style>
body { margin: 0; } ytd-masthead { display:block; height:56px }
ytd-watch-flexy, ytd-reel-video-renderer, ytd-shorts { display:block; }
#movie_player, #shorts-player { background:#121212; aspect-ratio:16 / 9 }
video { width:100%; height:100%; display:block; }
</style>
<ytd-masthead></ytd-masthead>
<video id="preview"></video>
<main></main>
<script>
let clicks = 0;
window.addEventListener('keydown', () => window.keys = (window.keys || 0) + 1);
window.routeTo = (id, shorts = false) => {
  const url = id ? (shorts ? '/shorts/' + id : '/watch?v=' + id) : '/feed/subscriptions';
  history.pushState({}, '', url);
  const main = document.querySelector('main');
  const player = '<div class="html5-video-player" id="'+ (shorts ? 'shorts-player' : 'movie_player') +'"><video class="html5-main-video"></video><button class="ytp-subtitles-button" aria-pressed="false" onclick="clicks++">CC</button></div>';
  main.innerHTML = !id ? '' : shorts
    ? '<ytd-shorts><ytd-reel-video-renderer><video></video></ytd-reel-video-renderer><ytd-reel-video-renderer is-active>'+player+'</ytd-reel-video-renderer></ytd-shorts>'
    : '<ytd-watch-flexy><div id="columns"><div id="primary">' + player + '</div><div id="secondary">Related</div></div></ytd-watch-flexy>';
  if (id) {
    const el = document.querySelector('.html5-video-player');
    el.getVideoData = () => ({ video_id: id, title: 'Lesson ' + id });
    el.getPlayerResponse = () => ({ videoDetails: {videoId:id}, captionTracks: id.startsWith('none') ? [] :
      [{baseUrl:'/api/timedtext?v=' + id + '&lang=en'}] });
    const v = el.querySelector('video');
    Object.defineProperties(v, {duration: {value:15000}, paused:{value:true, writable:true},
      currentTime: {get(){return this.t || 0}, set(t){this.t=t; this.dispatchEvent(new Event('seeked'))}}});
    v.play = async () => { v.paused = false; v.dispatchEvent(new Event('play')); };
    v.pause = () => { v.paused = true; v.dispatchEvent(new Event('pause')); };
  }
  document.dispatchEvent(new Event('yt-navigate-finish', { bubbles:true }));
};
if(location.pathname === '/watch') routeTo(new URL(location.href).searchParams.get('v'));
</script></html>`;

async function setup(t, id = 'first', options = {}) {
  const page = await browser.newPage({ viewport: { width: 1320, height: 820 }, ...options });
  const errors = [];
  const requests = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (route.request().resourceType() === 'document') return route.fulfill({ contentType: 'text/html', body: pageHtml });
    if (url.pathname !== '/api/timedtext') return route.abort();
    const video = url.searchParams.get('v');
    requests.push(video);
    if (video === 'slow') await new Promise(r => setTimeout(r, 500));
    if (video === 'limited') return route.fulfill({ status: 429, body: '' });
    const events = Array.from({ length: video === 'first' ? 5000 : 20 }, (_, i) => ({
      tStartMs: 3000 * i, dDurationMs: 3000, segs: [{ utf8: video + ' prompt ' + i + ' with a sentence.' }],
    }));
    return route.fulfill({ json: { events } });
  });
  await page.addInitScript({ content: `
    window.unsafeWindow = window;
    window.store = { linkual_auto_update_check: 'false', linkual_api_ctxSize: '0',
      linkual_vocab_queue: JSON.stringify([{id:'old', word:'original',status:'idle'}]) };
    window.GM_getValue = k => store[k];
    window.GM_setValue = (k,v) => store[k] = v;
    window.GM_deleteValue = k => delete store[k];
    window.GM_xmlhttpRequest = opts => {
      if (opts.method !== 'POST') throw Error('Unexpected update check');
      window.lastRequest = JSON.parse(opts.data);
      if (opts.url === 'https://example.com/linkualog/api/vocabulary/add') {
        window.setTimeout(() => opts.onload({status:200, responseText:'{}'}), 5);
        return {abort(){}};
      }
      const response = new Response('data: {"choices":[{"delta":{"content":"Sample answer"}}]}\\n\\n').body;
      window.setTimeout(()=>opts.onreadystatechange({readyState:2,response}), 15);
      return {abort(){}};
    };
    ${script}` });
  await page.goto('https://www.youtube.com/watch?v=' + id);
  await page.locator('.ll-panel').waitFor();
  return { page, requests };
}

test('long video, seek, search, pause, repeat, scroll and scoped keyboard interaction', async t => {
  const { page, requests } = await setup(t);
  const search = page.getByPlaceholder('搜索字幕');
  await search.waitFor();
  assert.equal(await page.locator('.ll-panel').evaluate(el => getComputedStyle(el).position), 'fixed');
  assert.ok(await page.locator('.ll-row').count() < 50);
  await search.pressSequentially('PROMPT 4997');
  await page.locator('.ll-text mark').waitFor();
  assert.equal(await page.locator('.ll-text').count(), 1);
  await search.press('Enter');
  assert.equal(await page.evaluate(() => window.keys), undefined);
  await page.getByTitle('回到当前字幕').click();
  const current = page.locator('.ll-cue[aria-current] .ll-text');
  await current.waitFor();
  assert.match(await current.innerText(), /prompt 4997/);
  assert.ok(await page.locator('.ll-row').count() < 50);
  await page.getByTitle('下一句').click();
  await page.locator('.ll-cue[aria-current] [data-cue="4998"]').waitFor();
  await page.getByTitle('上一句').click();
  await page.getByTitle('单句循环', { exact: true }).click();
  await page.evaluate(() => { document.querySelector('.html5-main-video').currentTime = 14994.1; });
  assert.equal(await page.locator('.html5-main-video').evaluate(v => v.currentTime), 14991);
  await page.getByTitle('下一句').click();
  await page.locator('.ll-cue[aria-current] [data-cue="4998"]').waitFor();
  await page.getByTitle('取消单句循环').waitFor();
  await page.locator('.html5-main-video').evaluate(v => {
    v.t = 100;
    v.dispatchEvent(new Event('seeking'));
    v.dispatchEvent(new Event('seeked'));
  });
  await page.getByTitle('单句循环', { exact: true }).waitFor();
  assert.equal(await page.locator('.html5-main-video').evaluate(v => v.currentTime), 100);
  await page.getByTitle('暂停', { exact: true }).click();
  await page.locator('.ll-list').dispatchEvent('wheel', { deltaY: -20 });
  await page.getByTitle('回到当前字幕').waitFor();
  await page.evaluate(() => { document.querySelector('.html5-main-video').currentTime = 10; });
  await page.getByTitle('回到当前字幕').click();
  await page.locator('.ll-cue[aria-current] [data-cue="3"]').waitFor();
  await page.locator('.ll-cue[aria-current] .ll-pin').click();
  assert.deepEqual(await page.evaluate(() => [clicks, document.querySelector('#preview').currentTime,
    document.querySelector('.html5-main-video').currentTime,document.querySelector('.html5-main-video').paused]), [0,0,9,true]);
  assert.deepEqual(requests, ['first']);
});

test('ads, inline previews and stale players cannot receive panel commands', async t => {
  const { page, requests } = await setup(t, 'content');
  await page.getByTitle('下一句').waitFor();
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    player.classList.add('ad-showing');
    player.querySelector('video').dispatchEvent(new Event('play'));
  });
  await page.locator('.ll-play:disabled').waitFor();
  await page.locator('.ll-time').nth(3).click();
  assert.equal(await page.locator('.html5-main-video').evaluate(v => v.currentTime), 0);
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    player.classList.remove('ad-showing');
    player.getVideoData = () => ({video_id: 'previous'});
    player.querySelector('video').dispatchEvent(new Event('play'));
  });
  await page.locator('.ll-time').nth(3).click();
  assert.equal(await page.locator('.html5-main-video').evaluate(v => v.currentTime), 0);
  await page.evaluate(() => {
    document.querySelector('#movie_player').remove();
    document.querySelector('#preview').dispatchEvent(new Event('play'));
  });
  await page.locator('.ll-time').nth(3).click();
  assert.equal(await page.locator('#preview').evaluate(v => v.currentTime), 0);
  assert.equal(await page.locator('.ll-play').isDisabled(), true);
  // Reuse the last matching performance entry even when the player was removed.
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/timedtext')),
    page.getByTitle('重新获取在线字幕').click(),
  ]);
  await page.locator('[data-cue="0"]').waitFor();
  await page.getByTitle('收起字幕').click();
  await page.locator('.ll-launcher').click();
  await page.locator('[data-cue="0"]').waitFor();
  assert.deepEqual(requests, ['content', 'content']);
});

test('selection saves the right context, time and title, keeps the old queue and analysis', async t => {
  const { page } = await setup(t, 'queue');
  await page.evaluate(() => {
    localStorage.setItem('linkual_api_url', 'https://example.org/page-api');
    localStorage.setItem('linkual_api_key', 'page-value');
    localStorage.setItem('linkual_vocab_queue', JSON.stringify({ updatedAt: Date.now(), tasks: [{ word: 'stale' }] }));
  });
  const line = page.locator('[data-cue="2"]');
  await line.evaluate(el => {
    const selection = window.getSelection();
    selection.setBaseAndExtent(el.firstChild, 6, el.firstChild, 12);
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await page.locator('.ll-save').click();
  await page.getByTitle('制卡队列').click();
  await page.locator('.linkual-vocab-queue-panel').getByText('original').waitFor();
  const [item, previous] = await page.evaluate(() => JSON.parse(store.linkual_vocab_queue).tasks);
  assert.equal(item.word, 'prompt');
  assert.equal(item.context, 'queue prompt 2 with a sentence.');
  assert.equal(item.source, 'Lesson queue');
  assert.deepEqual(item.youtube, {url:'https://www.youtube.com/watch?v=queue', timestamp:6});
  assert.equal(previous.word, 'original');
  assert.equal(await page.evaluate(() => localStorage.getItem('linkual_vocab_queue')), null);
  await page.getByTitle('关闭队列').click();
  await page.locator('.ll-parse').first().click();
  await page.locator('.ai-box').getByText(/API Key/).waitFor();
  await page.getByTitle('全局设置').click();
  assert.notEqual(await page.locator('input[name=url]').inputValue(), 'https://example.org/page-api');
  await page.locator('input[name=key]').fill('test-value');
  await page.locator('input[name=lanUrl]').fill('https://example.com/linkualog/api/vocabulary/add');
  await page.getByText('保存设置').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('linkual_api_key')), null);
  await page.getByTitle('重新解析').click();
  await page.getByText('Sample answer').waitFor();
  assert.match(await page.evaluate(() => lastRequest.messages.at(-1).content), /queue prompt 0/);
  await page.getByTitle('制卡队列').click();
  await page.getByText('发送并保留').first().click();
  await page.getByText('发送成功').waitFor();
  const sent = await page.evaluate(() => lastRequest);
  assert.equal(sent.word, item.word);
  assert.equal(sent.context, item.context);
  assert.deepEqual(sent.youtube, item.youtube);
  assert.equal(sent.source_url, item.youtube.url);
  assert.equal(sent.fetch_llm, false);
});

test('SPA navigation, late results, active Shorts, passive caption capture and cleanup', async t => {
  const { page } = await setup(t, 'slow');
  await page.evaluate(() => routeTo('second', true));
  await page.locator('[data-cue="0"]').waitFor();
  await page.waitForTimeout(600);
  assert.match(await page.locator('.ll-text').first().innerText(), /second/);
  await page.locator('.ll-time').nth(2).click();
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('video')].map(v => v.currentTime)), [0,0,6]);
  await page.evaluate(() => routeTo('none1', true));
  await page.locator('.ll-empty').waitFor();
  await page.evaluate(() => fetch('/api/timedtext?lang=en&v=none1'));
  await page.locator('[data-cue="0"]').waitFor();
  assert.match(await page.locator('.ll-text').first().innerText(), /none1/);
  await page.getByTitle('网页全屏', {exact:true}).click();
  await page.locator('html.linkual-custom-fullscreen').waitFor();
  await page.evaluate(() => routeTo(null));
  await page.locator('.ll-panel').waitFor({ state:'detached' });
  assert.equal(await page.evaluate(() => !!document.querySelector('#linkual-youtube-layout, .linkual-custom-fullscreen, [data-linkual-youtube]')), false);
  await page.locator('.linkual-universal-expand-bar').waitFor();
  await page.evaluate(() => routeTo('third'));
  await page.locator('[data-cue="0"]').waitFor();
  assert.match(await page.locator('.ll-text').first().innerText(), /third/);
});

test('rate limit, local SRT/XML fallback, mobile layout, collapse and restore', async t => {
  const { page, requests } = await setup(t, 'limited', {viewport:{width:390,height:800}, hasTouch:true, isMobile:true});
  await page.getByText('重试', { exact:true }).waitFor();
  assert.deepEqual(requests, ['limited']);
  await page.locator('.ll-bottom').waitFor();
  const load = (name, body) => page.locator('.ll-panel input[type=file]').setInputFiles({name, mimeType:'text/plain', buffer:Buffer.from(body)});
  await load('example.srt', '1\r\n00:00:05,500 --> 00:00:08,000\r\nLocal example');
  await page.getByText('Local example').waitFor();
  await page.getByTitle('收起字幕').tap();
  await page.locator('.ll-launcher').waitFor();
  assert.equal(await page.locator('#linkual-youtube-layout').count(),0);
  await page.locator('.ll-launcher').tap();
  await page.getByText('Local example').waitFor();
  await load('sample.xml', '<timedtext><body><p t="4000" d="2000"><s>XML </s><s>line</s></p></body></timedtext>');
  await page.getByText('XML line').waitFor();
  await page.locator('.ll-time').tap();
  assert.equal(await page.locator('.html5-main-video').evaluate(v => v.currentTime),4);
  await page.setViewportSize({width:840,height:390});
  await page.locator('.ll-right').waitFor();
  await page.getByTitle('移到底部').tap();
  await page.locator('.ll-bottom').waitFor();
  assert.equal(await page.evaluate(() => store.linkual_layout_position_YouTube),'bottom');
});

test('loaded HTML5 captions leave CC state alone and survive fullscreen host changes', async t => {
  const { page, requests } = await setup(t, 'none2');
  await page.evaluate(() => {
    const video = document.querySelector('.html5-main-video');
    const track = video.addTextTrack('captions', 'English', 'en-US');
    track.mode = 'hidden';
    track.addCue(new VTTCue(0,4,'Native caption'));
    video.dispatchEvent(new Event('loadedmetadata'));
  });
  await page.getByText('Native caption').waitFor();
  await page.locator('#movie_player').evaluate(el => el.requestFullscreen());
  await page.locator('#movie_player > #linkual-root').waitFor({ state:'attached' });
  await page.getByText('Native caption').waitFor();
  await page.evaluate(() => document.exitFullscreen());
  await page.locator('body > #linkual-root').waitFor({ state:'attached' });
  assert.deepEqual(await page.evaluate(() => [clicks, document.querySelector('.html5-main-video').textTracks[0].mode]), [0,'hidden']);
  assert.deepEqual(requests, []);
});
