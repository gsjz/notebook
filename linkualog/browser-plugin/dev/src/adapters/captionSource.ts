import type { Subtitle } from '../types';
import { observeTimedText } from './observeTimedText';
import {
  fetchYouTubeCaptionsFromPlayer, getTimedTextVideoId, isEnglishTimedTextUrl, parseYouTubeTimedTextPayload,
} from './youtubeCaptions';
import { nativeCaptions } from './nativeCaptions';
import type { YouTubeAdapter } from './YouTubeAdapter';

export type CaptionTrack = { subtitles: Subtitle[]; source: string };
const cache = new Map<string, CaptionTrack>();
const listeners = new Set<(id: string, track: CaptionTrack) => void>();

function remember(id: string, track: CaptionTrack) {
  cache.delete(id);
  cache.set(id, track);
  if (cache.size > 5) cache.delete(cache.keys().next().value!);
  listeners.forEach(listener => listener(id, track));
}

function describe(url: string) {
  const parsed = new URL(url, location.href);
  if (parsed.pathname.endsWith('/get_panel')) return '转写文稿';
  const params = parsed.searchParams;
  return params.get('tlang') ? '自动译英' : params.get('kind') === 'asr' ? '自动英语' : '英语';
}

// Install before the first player request, even on the home page before SPA navigation.
export function listenForCaptions(win: Window & typeof globalThis) {
  return observeTimedText(win, (url, payload) => {
    const id = getTimedTextVideoId(url);
    if (!id || !isEnglishTimedTextUrl(url) || cache.has(id)) return;
    const subtitles = parseYouTubeTimedTextPayload(payload);
    if (subtitles.length) remember(id, { subtitles, source: describe(url) });
  });
}

// A bounded retry lets Polymer hydrate the player. Passive CC still works after timeout.
export function loadCaptions(adapter: YouTubeAdapter, onTrack: (track: CaptionTrack | null) => void, refresh: boolean) {
  const { id } = adapter.page;
  if (refresh) cache.delete(id);
  const cached = cache.get(id);
  if (cached) {
    onTrack(cached);
    return;
  }
  const delays = [0, 750, 2200];
  const tried = new Set<string>();
  let limited = false;
  function checkNative() {
    const subtitles = nativeCaptions(adapter);
    if (subtitles.length) remember(id, { subtitles, source: '英语' });
  }
  let timer = 0;
  let request: AbortController | undefined;
  let stopped = false;

  function stop() {
    stopped = true;
    window.clearTimeout(timer);
    request?.abort();
    listeners.delete(receive);
    document.removeEventListener('load', onLoad, true);
    document.removeEventListener('loadedmetadata', checkNative, true);
  }
  function receive(videoId: string, track: CaptionTrack) {
    if (id !== videoId || stopped) return;
    stop();
    onTrack(track);
  }

  async function attempt(index: number) {
    checkNative();
    if (stopped) return;
    const last = index === delays.length - 1;
    request = new AbortController();
    const timeout = window.setTimeout(() => request?.abort(), 4800);
    try {
      const result = await fetchYouTubeCaptionsFromPlayer(id, {
        playerEl: adapter.player,
        win: typeof unsafeWindow === 'undefined' ? window : unsafeWindow,
        signal: request.signal,
        allowInnertube: last, tried, onRateLimit: () => { limited = true; },
      });
      if (!stopped && result?.videoId === id && result.subtitles.length) {
        remember(id, { subtitles: result.subtitles, source: describe(result.url) });
      }
    } catch {
      // During navigation the player and its pending requests can disappear together.
    } finally {
      window.clearTimeout(timeout);
    }
    if (stopped) return;
    if (last || limited) onTrack(null);
    else timer = window.setTimeout(() => void attempt(index + 1), delays[index + 1]);
  }

  function onLoad(event: Event) {
    if (event.target instanceof HTMLTrackElement) checkNative();
  }
  listeners.add(receive);
  document.addEventListener('load', onLoad, true);
  document.addEventListener('loadedmetadata', checkNative, true);
  void attempt(0);
  return stop;
}
