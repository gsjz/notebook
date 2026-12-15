import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { transformWithEsbuild } from 'vite';

const source = new URL('../src/adapters/youtubeCaptions.ts', import.meta.url);
const { code } = await transformWithEsbuild(await readFile(source, 'utf8'), source.pathname);
const {
  extractYouTubeCaptionTracks, fetchYouTubeCaptionsFromPlayer, getTimedTextVideoId,
  isEnglishTimedTextUrl, parseSubtitleFile, parseYouTubeTimedTextPayload: parse,
} = await import('data:text/javascript,' + encodeURIComponent(code));

globalThis.window = { location: new URL('https://www.youtube.com/watch?v=current') };
globalThis.document = { documentElement: { lang: 'en' }, scripts: [], querySelector: () => null };
const track = (lang = 'en', params = '') => ({ baseUrl: '/api/timedtext?v=current&lang=' + lang + params });
const event = (tStartMs, dDurationMs, ...parts) => ({ tStartMs, dDurationMs, segs: parts.map(utf8 => ({ utf8 })) });
const captions = JSON.stringify({ events: [event(1000, 1000, 'Good morning!')] });

test('JSON3 skips window events, orders lines, coalesces duplicates and clips overlapping windows', () => {
  const payload = { events: [
    event('3100', null, 'last'),
    event(0, 4000, '  A', '\n', 'test   &amp; \u200bmore'),
    event(0, 4000, 'A test & more'), { tStartMs: 500 }, event(600, 0, '\n'),
    event(1000, 0, 'I&#39;m'), event(2000, 300, 'here.'),
    event(-200, 100, 'negative'), event('bad', 400, 'broken'), event(null, 100, 'bad'), { segs: 123 },
  ] };
  const expected = [
    { start: 0, end: 1, text: 'A test & more' }, { start: 1, end: 2, text: "I'm" },
    { start: 2, end: 2.3, text: 'here.' }, { start: 3.1, end: 6.1, text: 'last' },
  ];
  assert.deepEqual(parse(payload), expected);
  assert.deepEqual(parse(JSON.stringify(payload)), expected);
  for (const empty of [null, '', '{bad json', ' ', 0, { events: [null] }]) assert.deepEqual(parse(empty), []);
});

test('WebVTT accepts cue IDs and settings, discarding repeated ASR bridge lines', () => {
  const vtt = [
    'WEBVTT\nKind: captions', 'NOTE example', 'id\n00:01.000 --> 00:02.000 align:start\nHello <c>there</c>',
    '00:02.000 --> 00:02.010\nHello there', '00:02.010 --> 00:03.000\nHello there\nHi<00:02.330> again',
    '01:01:05.100 --> 01:01:06.000\nHi again',
  ].join('\n\n').replaceAll('\n', '\r\n');
  assert.deepEqual(parse(vtt), [
    { start: 1, end: 2, text: 'Hello there' }, { start: 2.01, end: 3, text: 'Hi again' },
    { start: 3665.1, end: 3666, text: 'Hi again' },
  ]);
});

test('timedtext helpers check the output language, endpoint, and host', () => {
  assert.equal(getTimedTextVideoId(track().baseUrl), 'current');
  assert.equal(isEnglishTimedTextUrl(track('en_GB').baseUrl), true);
  assert.equal(isEnglishTimedTextUrl(track('en-US', '&tlang=fr').baseUrl), false);
  assert.equal(isEnglishTimedTextUrl(track('fr', '&tlang=en').baseUrl), true);
  assert.equal(isEnglishTimedTextUrl('https://notyoutube.com' + track().baseUrl), false);
  assert.equal(getTimedTextVideoId('/somewhere?v=current&lang=en'), null);
});

test('SRT imports retain intentional repetitions and skip invalid times', () => {
  const srt = [
    '1\n00:00:10,500 --> 00:00:12,000\n<i>Repeat</i>',
    '2\n00:00:12,000 --> 00:00:15,150\nRepeat\nwith me',
    '3\n00:00:16,000 --> 00:00:15,150\ninvalid',
  ].join('\n\n');
  assert.deepEqual(parseSubtitleFile(srt), [
    { start: 10.5, end: 12, text: 'Repeat' }, { start: 12, end: 15.15, text: 'Repeat with me' },
  ]);
});

test('empty timedtext falls back to the current watch page transcript once, including all sections', async t => {
  const tag = 'PAmodern_transcript_view';
  const command = { updateEngagementPanelContentCommand: {
    contentSourcePanelIdentifier: { tag }, globalConfiguration: { params: 'panel-params' },
  } };
  const buttonRenderer = { command: { commandExecutorCommand: { commands: [command] } } };
  const items = [{ videoDescriptionTranscriptSectionRenderer: { primaryButton: { buttonRenderer } } }];
  const watchData = videoId => ({
    currentVideoEndpoint: { watchEndpoint: { videoId } },
    engagementPanels: [{ engagementPanelSectionListRenderer: { content: { structuredDescriptionContentRenderer: { items } } } }],
  });
  const context = { client: { hl: 'zh-CN', clientVersion: '1' } };
  const win = { ytInitialData: watchData('previous'), ytcfg: { data_: { INNERTUBE_CONTEXT: context } } };
  const row = (startTimeSeconds, text, videoId = 'current') => ({ macroMarkersPanelItemViewModel: {
    onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds, videoId } } },
    item: { timelineItemViewModel: { contentItems: [{ transcriptSegmentViewModel: { simpleText: text } }] } },
  } });
  const contents = [
    { itemSectionRenderer: { contents: [row('1.125', 'First'), row(2, 'Stale', 'previous')] } },
    { itemSectionRenderer: { contents: [row(5, 'Second')] } },
  ];
  const sections = [{ timedSyncDataList: [{ videoTimeMs: '1125', endTimeMs: '3805' }] }];
  const mutations = [{ payload: { timedMarkersListSyncEntity: { timedListData: { sections } } } }];
  const fetch = t.mock.method(globalThis, 'fetch', async (_, init) => init.method !== 'POST' ? new Response('') : Response.json({
    content: { engagementPanelSectionListRenderer: { content: { sectionListRenderer: { contents } } } },
    frameworkUpdates: { entityBatchUpdate: { mutations } },
  }));
  const options = { win, tried: new Set(), playerEl: { data: { captionTracks: [track()] } } };
  assert.equal(await fetchYouTubeCaptionsFromPlayer('current', options), null);
  assert.equal(fetch.mock.callCount(), 1);
  t.mock.method(document, 'querySelector', selector => selector.startsWith('ytd-watch-flexy') ? { data: watchData('current') } : null);
  const result = await fetchYouTubeCaptionsFromPlayer('current', options);
  assert.deepEqual(result.subtitles, [
    { start: 1.125, end: 3.805, text: 'First' }, { start: 5, end: 9, text: 'Second' },
  ]);
  const [url, init] = fetch.mock.calls[1].arguments;
  assert.equal(new URL(url).pathname, '/youtubei/v1/get_panel');
  assert.deepEqual(JSON.parse(init.body), {
    context: { client: { hl: 'en', clientVersion: '1' } }, panelId: tag, params: 'panel-params',
  });
  assert.equal(context.client.hl, 'zh-CN');
  assert.equal(await fetchYouTubeCaptionsFromPlayer('current', options), null);
  assert.equal(fetch.mock.callCount(), 2);
});

test('tracklist arrays, nested responses and stale player IDs are handled across SPA transitions', () => {
  const good = track();
  const wrong = { baseUrl: '/api/timedtext?v=previous&lang=en' };
  const noId = { baseUrl: '/api/timedtext?lang=en' };
  const playerEl = {
    getVideoData: () => ({ video_id: 'current' }),
    getPlayerResponse: () => JSON.stringify({ videoDetails: { videoId: 'previous' }, captionTracks: [noId] }),
    getOption: (_, key) => key === 'tracklist' ? [wrong, good, good] : null,
  };
  const win = { ytInitialPlayerResponse: { captions: { playerCaptionsTracklistRenderer: { captionTracks: [noId, wrong] } } } };
  assert.deepEqual(extractYouTubeCaptionTracks({ playerEl, win, videoId: 'current' }), [good]);
});

test('script fallback checks the response owner before completing an ID-less track', async t => {
  const script = videoId => ({
    textContent: 'var ytInitialPlayerResponse = ' + JSON.stringify({
      videoDetails: { videoId, title: 'a "quoted" } title' },
      captions: { playerCaptionsTracklistRenderer: {
        captionTracks: [{ baseUrl: '/api/timedtext?lang=en', kind: 'asr' }],
      } },
    }) + ';',
  });
  document.scripts = [script('current'), script('previous')];
  t.after(() => { document.scripts = []; });
  t.mock.method(globalThis, 'fetch', async () => new Response(captions));
  const result = await fetchYouTubeCaptionsFromPlayer('current');
  const params = new URL(result.url).searchParams;
  assert.equal(params.get('v'), 'current');
  assert.equal(params.get('kind'), 'asr');
  assert.equal(params.get('fmt'), 'json3');
});

test('an existing native CC resource can be reused when the script starts late', async t => {
  const name = 'https://www.youtube.com' + track('en', '&fmt=json3&existing=1').baseUrl;
  const win = { performance: { getEntriesByType: () => [{ name }, { name: name.replace('current', 'previous') }] } };
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(captions));
  const result = await fetchYouTubeCaptionsFromPlayer('current', { win });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(result.url, name);
  assert.deepEqual(result.subtitles, parse(captions));
});

test('try manual English, then ASR, then translation even if the first track throws', async t => {
  const playerEl = { getPlayerResponse: () => ({ captionTracks: [
    { ...track('fr'), isTranslatable: true }, track('it'), track('en-US', '&kind=asr'), track('en-GB'),
  ] }) };
  const urls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(new URL(url).searchParams);
    if (urls.length === 1) throw new Error('expired track');
    return new Response(urls.length === 2 ? '' : captions);
  });
  const result = await fetchYouTubeCaptionsFromPlayer('current', { playerEl });
  assert.equal(result.videoId, 'current');
  assert.deepEqual(urls.map(params => [params.get('lang'), params.get('tlang')]),
    [['en-GB', null], ['en-US', null], ['fr', 'en']]);
});

test('fallback player response is optional and shares cancellation with timedtext', async t => {
  const win = { ytcfg: { data_: { INNERTUBE_API_KEY: 'test', INNERTUBE_CLIENT_VERSION: 'test' } } };
  const controller = new AbortController();
  const options = { win, signal: controller.signal };
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, init) => {
    if (init.method === 'POST') return Response.json({ captionTracks: [track()] });
    controller.abort();
    return new Response(captions);
  });
  assert.equal(await fetchYouTubeCaptionsFromPlayer('current', { ...options, allowInnertube: false }), null);
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(fetchYouTubeCaptionsFromPlayer('current', options), { name: 'AbortError' });
  await assert.rejects(fetchYouTubeCaptionsFromPlayer('current', options), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 2);
  assert.ok(fetch.mock.calls.every(call => call.arguments[1].signal === controller.signal));
  assert.equal(JSON.parse(fetch.mock.calls[0].arguments[1].body).videoId, 'current');
});

test('many translation options do not cause unbounded requests', async t => {
  const captionTracks = Array.from({ length: 100 }, (_, i) => ({ ...track('fr', '&index=' + i), isTranslatable: true }));
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 403 }));
  const result = await fetchYouTubeCaptionsFromPlayer('current', { playerEl: { data: { captionTracks } } });
  assert.equal(result, null);
  assert.equal(fetch.mock.callCount(), 3);
});
