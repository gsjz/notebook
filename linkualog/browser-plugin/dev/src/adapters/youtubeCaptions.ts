import type { Subtitle } from '../types';

interface YouTubeCaptionTrack {
  baseUrl: string;
  languageCode?: string;
  vssId?: string;
  kind?: string;
  isTranslatable?: boolean;
}

interface FetchOptions {
  playerEl?: Element | null;
  win?: any;
  videoId?: string | null;
  signal?: AbortSignal;
  allowInnertube?: boolean;
  tried?: Set<string>;
  onRateLimit?: () => void;
}

export interface YouTubeCaptionFetchResult {
  videoId: string | null;
  subtitles: Subtitle[];
  url: string;
}

function fromJson(value: unknown) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}

function numeric(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim()) return Number(value);
  return NaN;
}

// Decode caption entities as plain text. Never insert remote markup in the page.
const ENTITIES: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '',
};

function cleanText(text: string) {
  return text.replace(/&(amp|quot|apos|lt|gt|nbsp|lrm|rlm|#\d+|#x[\da-f]+);/gi, (match, name: string) => {
    const key = name.toLowerCase();
    if (key[0] !== '#') return ENTITIES[key];
    const code = key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  }).replace(/[\u200b\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeCues(cues: Subtitle[]): Subtitle[] {
  const sorted = cues.filter(cue => Number.isFinite(cue.start) && cue.start >= 0)
    .sort((a, b) => a.start - b.start);
  const rows: Subtitle[] = [];
  const lines = new Set<string>();
  for (const cue of sorted) {
    const text = cleanText(cue.text);
    if (!text) continue;
    const end = Number.isFinite(cue.end) && cue.end > cue.start ? cue.end : cue.start;
    const previous = rows[rows.length - 1];
    // Multiple windows can supply different lines for the same instant.
    if (previous && previous.start === cue.start) {
      if (!lines.has(text)) previous.text += ' ' + text;
      previous.end = Math.max(previous.end, end);
    } else {
      lines.clear();
      rows.push({ text, start: cue.start, end });
    }
    lines.add(text);
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const nextStart = rows[i + 1]?.start;
    // Rolling automatic captions often keep each window alive past the next cue.
    if (row.end <= row.start) row.end = row.start + 3;
    if (nextStart !== undefined) row.end = Math.min(row.end, nextStart);
  }
  return rows;
}

function parseJsonTimedText(data: any) {
  if (!Array.isArray(data?.events)) return [];
  const cues: Subtitle[] = [];
  for (const event of data.events) {
    if (!Array.isArray(event?.segs)) continue;
    const text = event.segs.map((seg: any) => typeof seg?.utf8 === 'string' ? seg.utf8 : '').join('');
    const ms = numeric(event.tStartMs);
    cues.push({ text, start: ms / 1000, end: (ms + numeric(event.dDurationMs)) / 1000 });
  }
  return normalizeCues(cues);
}

function parseXmlTimedText(xml: string) {
  if (typeof DOMParser === 'undefined' || /<!doctype/i.test(xml)) return [];
  const doc = tryRead(() => new DOMParser().parseFromString(xml, 'text/xml'));
  if (!doc || doc.querySelector('parsererror')) return [];
  const cues: Subtitle[] = [];
  for (const node of doc.querySelectorAll('transcript text[start], timedtext p[t]')) {
    const legacy = node.hasAttribute('start');
    const offset = numeric(node.getAttribute(legacy ? 'start' : 't'));
    const duration = numeric(node.getAttribute(legacy ? 'dur' : 'd'));
    const scale = legacy ? 1 : 1000;
    for (const br of node.querySelectorAll('br')) br.replaceWith(' ');
    cues.push({ text: node.textContent || '', start: offset / scale, end: (offset + duration) / scale });
  }
  return normalizeCues(cues);
}

function parseVttTime(value: string) {
  if (!/^(?:\d+:)?\d{2}:\d{2}\.\d{3}$/.test(value)) return NaN;
  return value.split(':').reduce((seconds, part) => 60 * seconds + Number(part), 0);
}

function parseWebVtt(text: string, srt = false) {
  const cues: Subtitle[] = [];
  let previousLine = '';
  let previousEnd = 0;
  for (const block of text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)) {
    const lines = block.split('\n');
    if (/^(WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0])) continue;
    const index = lines[0].includes('-->') ? 0 : 1;
    const timing = lines[index]?.match(/^\s*(\S+)\s+-->\s+(\S+)/);
    if (!timing) continue;
    const start = parseVttTime(timing[1].replace(',', '.'));
    const end = parseVttTime(timing[2].replace(',', '.'));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const content = lines.slice(index + 1).map(line => line.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    if (!content.length) continue;
    // YouTube's rolling VTT repeats the previous line, sometimes in a 10 ms bridge cue.
    if (!srt && start <= previousEnd + 0.02 && content[0] === previousLine && (content.length > 1 || end - start < 0.05)) {
      content.shift();
    }
    previousEnd = end;
    if (!content.length) continue;
    previousLine = content[content.length - 1];
    cues.push({ text: content.join(' '), start, end });
  }
  return normalizeCues(cues);
}

export function parseYouTubeTimedTextPayload(payload: unknown): Subtitle[] {
  if (typeof payload !== 'string') return parseJsonTimedText(payload);
  const text = payload.trim();
  if (text.startsWith('WEBVTT')) return parseWebVtt(text);
  if (text.startsWith('<')) return parseXmlTimedText(text);
  return text.startsWith('{') ? parseJsonTimedText(fromJson(text)) : [];
}

export function parseSubtitleFile(text: string) {
  const input = text.trim();
  if (input.startsWith('WEBVTT') || input.startsWith('<') || input.startsWith('{')) {
    return parseYouTubeTimedTextPayload(input);
  }
  return parseWebVtt(input, true);
}


// YouTube's "Show transcript" action also works when timedtext returns an
// empty body. Use only the descriptor supplied by the current watch page.
const TRANSCRIPT_PANEL = 'PAmodern_transcript_view';

function transcriptParams(data: any, videoId: string): string | undefined {
  if (data?.currentVideoEndpoint?.watchEndpoint?.videoId !== videoId || !Array.isArray(data.engagementPanels)) return;
  for (const panel of data.engagementPanels) {
    const items = panel?.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const button = item?.videoDescriptionTranscriptSectionRenderer?.primaryButton?.buttonRenderer;
      const commands = button?.command?.commandExecutorCommand?.commands;
      if (!Array.isArray(commands) || button.isDisabled) continue;
      for (const command of commands) {
        const update = command?.updateEngagementPanelContentCommand;
        const params = update?.globalConfiguration?.params;
        if (update?.contentSourcePanelIdentifier?.tag === TRANSCRIPT_PANEL && typeof params === 'string') return params;
      }
    }
  }
}

function parseTranscriptPanel(data: any, videoId: string) {
  const sections = data?.content?.engagementPanelSectionListRenderer?.content?.sectionListRenderer?.contents;
  if (!Array.isArray(sections)) return [];
  const ends = new Map<number, number>();
  const mutations = data.frameworkUpdates?.entityBatchUpdate?.mutations;
  for (const mutation of Array.isArray(mutations) ? mutations : []) {
    const groups = mutation?.payload?.timedMarkersListSyncEntity?.timedListData?.sections;
    if (!Array.isArray(groups)) continue;
    for (const group of groups) {
      if (!Array.isArray(group?.timedSyncDataList)) continue;
      for (const marker of group.timedSyncDataList) {
        if (marker?.endTimeMs) ends.set(Number(marker.videoTimeMs), Number(marker.endTimeMs) / 1000);
      }
    }
  }

  const cues: Subtitle[] = [];
  for (const section of sections) {
    const rows = section?.itemSectionRenderer?.contents;
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const model = row?.macroMarkersPanelItemViewModel;
      const target = model?.onTap?.innertubeCommand?.watchEndpoint;
      const items = model?.item?.timelineItemViewModel?.contentItems;
      if (target?.videoId !== videoId || !Array.isArray(items)) continue;
      const start = numeric(target.startTimeSeconds);
      const text = items.map(item => item?.transcriptSegmentViewModel?.simpleText || '').join(' ');
      if (text.trim()) cues.push({ text, start, end: ends.get(Math.round(start * 1000)) ?? start + 4 });
    }
  }
  return normalizeCues(cues);
}

async function fetchTranscriptPanel(videoId: string, options: FetchOptions, tried: Set<string>) {
  const win = options.win || window;
  const watch = document.querySelector('ytd-watch-flexy:not([hidden])') as (Element & { data?: unknown }) | null;
  const params = transcriptParams(watch?.data, videoId) || transcriptParams(win.ytInitialData, videoId);
  const context = win.ytcfg?.get?.('INNERTUBE_CONTEXT') ?? win.ytcfg?.data_?.INNERTUBE_CONTEXT;
  if (!params || !context?.client?.clientVersion || tried.has(params)) return null;
  tried.add(params);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-YouTube-Client-Version': context.client.clientVersion,
  };
  const name = win.ytcfg?.get?.('INNERTUBE_CONTEXT_CLIENT_NAME');
  if (name) headers['X-YouTube-Client-Name'] = String(name);
  const url = new URL('/youtubei/v1/get_panel?prettyPrint=false', window.location.origin).href;
  const response = await fetch(url, {
    method: 'POST', credentials: 'same-origin', signal: options.signal, headers,
    body: JSON.stringify({
      // Request English without changing the interface language of the page.
      context: { ...context, client: { ...context.client, hl: 'en' } },
      panelId: TRANSCRIPT_PANEL, params,
    }),
  });
  if (response.status === 429) options.onRateLimit?.();
  if (!response.ok) return null;
  const subtitles = parseTranscriptPanel(await response.json(), videoId);
  return subtitles.length ? { videoId, subtitles, url } : null;
}

function timedTextUrl(value: string) {
  try {
    const url = new URL(value, globalThis.location?.href ?? 'https://www.youtube.com/');
    if (url.pathname !== '/api/timedtext' || !/^https?:$/.test(url.protocol)) return null;
    return /(^|\.)youtube(?:-nocookie)?\.com$/i.test(url.hostname) ? url : null;
  } catch { return null; }
}

export function getTimedTextVideoId(url: string): string | null {
  return timedTextUrl(url)?.searchParams.get('v') ?? null;
}

function isEnglish(lang?: string | null) {
  return typeof lang === 'string' && /^en(?:[-_]|$)/i.test(lang);
}

export function isEnglishTimedTextUrl(url: string) {
  const params = timedTextUrl(url)?.searchParams;
  return isEnglish(params?.get('tlang') || params?.get('lang'));
}

const RESPONSE_KEYS = [
  'playerResponse', 'player_response', 'captions', 'playerCaptionsTracklistRenderer',
  'args', 'data', 'playerData', 'response', 'captionTracks',
];

function collectTracks(value: unknown, tracks: Map<string, YouTubeCaptionTrack>, videoId?: string | null,
  owner?: string, depth = 0) {
  if (depth > 7) return;
  const data = fromJson(value);
  if (!data || typeof data !== 'object') return;
  if (Array.isArray(data)) {
    for (const item of data) collectTracks(item, tracks, videoId, owner, depth + 1);
    return;
  }
  const sourceId = data.videoDetails?.videoId || data.videoId || owner;
  if (videoId && sourceId && sourceId !== videoId) return;
  if (typeof data.baseUrl === 'string') {
    const url = timedTextUrl(data.baseUrl);
    if (!url) return;
    // An old player can stay mounted across SPA transitions. An ID-less track
    // needs a matching owner before we can safely fill in its video ID.
    if (videoId && (url.searchParams.get('v') || sourceId) !== videoId) return;
    if (!tracks.has(url.href)) tracks.set(url.href, data);
    return;
  }
  for (const key of RESPONSE_KEYS) {
    if (key in data) collectTracks(data[key], tracks, videoId, sourceId, depth + 1);
  }
}

function initialPlayerResponse(text: string) {
  const marker = text.match(/ytInitialPlayerResponse["'\]]*\s*=\s*\{/);
  if (!marker || marker.index === undefined) return;
  const start = marker.index + marker[0].length - 1;
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    if (quoted && text[i] === '\\') { i++; continue; }
    if (text[i] === '"') quoted = !quoted;
    if (quoted) continue;
    if (text[i] === '{') depth++;
    if (text[i] === '}' && --depth === 0) return text.slice(start, i + 1);
  }
}

function tryRead<T>(fn: () => T) {
  try { return fn(); } catch { return undefined; }
}

export function extractYouTubeCaptionTracks(options: FetchOptions = {}) {
  const { videoId, win = window } = options;
  const player: any = options.playerEl === undefined ? document.querySelector('.html5-video-player') : options.playerEl;
  const tracks = new Map<string, YouTubeCaptionTrack>();
  const owner = tryRead(() => player?.getVideoData?.()?.video_id);
  const collect = (fn: () => unknown, id?: string) => tryRead(() => collectTracks(fn(), tracks, videoId, id));

  // If native captions loaded before the userscript, the player may already
  // have requested a fresher URL than the one in its initial response.
  if (videoId) {
    const entries: PerformanceResourceTiming[] = tryRead(() => win.performance?.getEntriesByType('resource')) ?? [];
    for (const { name, responseStatus } of entries.slice(-160).reverse()) {
      if (responseStatus >= 400) continue;
      if (name.includes('/api/timedtext') && getTimedTextVideoId(name) === videoId && isEnglishTimedTextUrl(name)) {
        collect(() => ({ baseUrl: name }));
        break;
      }
    }
  }
  collect(() => player?.getPlayerResponse?.(), owner);
  collect(() => player?.getOption?.('captions', 'tracklist'), owner);
  collect(() => player?.getOption?.('captions', 'track'), owner);
  collect(() => win.ytInitialPlayerResponse);
  collect(() => win.ytplayer?.config?.args?.player_response);
  for (const el of [player, document.querySelector('ytd-reel-video-renderer[is-active], ytm-reel-item-renderer[is-active]'),
    document.querySelector('ytd-watch-flexy:not([hidden]), ytm-watch'), document.querySelector('ytd-player')]) {
    if (!el) continue;
    for (const key of ['data', 'playerData', 'playerResponse', '__data']) collect(() => el[key]);
  }
  if (!tracks.size) {
    for (const script of Array.from(document.scripts).slice(-40).reverse()) {
      const source = script.textContent;
      if (source?.includes('captionTracks')) collect(() => initialPlayerResponse(source));
      if (tracks.size) break;
    }
  }
  return [...tracks.values()];
}

function candidates(tracks: YouTubeCaptionTrack[], videoId: string | null) {
  const requests: { url: string; priority: number }[] = [];
  for (const track of tracks) {
    const url = timedTextUrl(track.baseUrl);
    if (!url) continue;
    const params = url.searchParams;
    const lang = params.get('lang') || track.languageCode;
    if (!lang) continue;
    const nativeEnglish = isEnglish(lang);
    if (!nativeEnglish && !track.isTranslatable && !isEnglish(params.get('tlang'))) continue;
    if (!params.get('lang')) params.set('lang', lang);
    if (videoId && !params.get('v')) params.set('v', videoId);
    if (nativeEnglish && params.has('tlang')) params.delete('tlang');
    if (!nativeEnglish && !isEnglish(params.get('tlang'))) params.set('tlang', 'en');
    const automatic = track.kind === 'asr' || params.get('kind') === 'asr' || /^a\./.test(track.vssId || '');
    if (automatic && !params.has('kind')) params.set('kind', 'asr');
    if (!params.has('fmt')) params.set('fmt', 'json3');
    const priority = (nativeEnglish ? 0 : 2) + (automatic ? 1 : 0);
    requests.push({ url: url.href, priority });
  }
  return requests.sort((a, b) => a.priority - b.priority);
}

async function fetchInnertubeCaptionTracks(videoId: string, options: FetchOptions) {
  const win = options.win || window;
  const get = (key: string) => tryRead(() => win.ytcfg?.get?.(key) ?? win.ytcfg?.data_?.[key]);
  const apiKey = get('INNERTUBE_API_KEY');
  if (!apiKey) return [];

  const context = get('INNERTUBE_CONTEXT') || {
    client: {
      clientName: get('INNERTUBE_CLIENT_NAME') || 'WEB',
      clientVersion: get('INNERTUBE_CLIENT_VERSION'),
      hl: get('HL') || document.documentElement.lang || 'en',
    },
  };
  if (!context.client?.clientVersion) return [];
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-YouTube-Client-Version': context.client.clientVersion,
  };
  const name = get('INNERTUBE_CONTEXT_CLIENT_NAME');
  if (name) headers['X-YouTube-Client-Name'] = String(name);
  const url = new URL('/youtubei/v1/player', window.location.origin);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('prettyPrint', 'false');
  const response = await fetch(url.href, {
    method: 'POST', credentials: 'same-origin', signal: options.signal, headers,
    body: JSON.stringify({ context, videoId }),
  });
  if (!response.ok) return [];
  const tracks = new Map<string, YouTubeCaptionTrack>();
  collectTracks(await response.json(), tracks, videoId, videoId);
  return [...tracks.values()];
}

export async function fetchYouTubeCaptionsFromPlayer(
  videoId: string | null,
  options: FetchOptions = {},
): Promise<YouTubeCaptionFetchResult | null> {
  const { signal } = options;
  signal?.throwIfAborted();
  const tried = options.tried ?? new Set<string>();
  let limited = false;

  async function tryTracks(tracks: YouTubeCaptionTrack[], limit: number) {
    for (const { url } of candidates(tracks, videoId)) {
      if (tried.has(url)) continue;
      if (limit-- <= 0) break;
      signal?.throwIfAborted();
      tried.add(url);
      try {
        const response = await fetch(url, { credentials: 'include', signal });
        if (response.status === 429) {
          limited = true;
          options.onRateLimit?.();
          return null;
        }
        if (!response.ok) continue;
        const subtitles = parseYouTubeTimedTextPayload(await response.text());
        signal?.throwIfAborted();
        if (subtitles.length) return { videoId: getTimedTextVideoId(url) || videoId, subtitles, url };
      } catch {
        // A single expired or unavailable track must not block the next candidate.
        signal?.throwIfAborted();
      }
    }
    return null;
  }

  const tracks = extractYouTubeCaptionTracks({ ...options, videoId });
  const english = tracks.filter(track => isEnglish(track.languageCode) || isEnglishTimedTextUrl(track.baseUrl));
  const found = await tryTracks(english, 3);
  signal?.throwIfAborted();
  if (found || limited) return found;
  if (videoId && (!tracks.length || english.length)) {
    try {
      const transcript = await fetchTranscriptPanel(videoId, {
        ...options, onRateLimit: () => { limited = true; options.onRateLimit?.(); },
      }, tried);
      signal?.throwIfAborted();
      if (transcript || limited) return transcript;
    } catch { signal?.throwIfAborted(); }
  }
  if (options.allowInnertube === false) return null;
  const translated = await tryTracks(tracks, english.length ? 1 : 3);
  if (translated || limited || !videoId) return translated;
  try {
    const fresh = await fetchInnertubeCaptionTracks(videoId, options);
    signal?.throwIfAborted();
    return await tryTracks(fresh, 1);
  } catch {
    signal?.throwIfAborted();
    return null;
  }
}
