import { useCallback, useEffect, useRef, useState } from 'react';
import type { Subtitle } from '../types';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';

export function indexAt(subs: Subtitle[], time: number) {
  let lo = 0;
  let hi = subs.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (subs[mid].start <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

export function formatTime(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.floor(Math.max(0, seconds)) : 0;
  const minutes = Math.floor(total / 60);
  const padded = (n: number) => String(n).padStart(2, '0');
  return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + padded(minutes % 60) : minutes) + ':' + padded(total % 60);
}

export function useVideoSync(subs: Subtitle[], adapter: YouTubeAdapter) {
  const [state, set] = useState({ active: -1, paused: true, available: false, cursor: -1 });
  const [loop, setLoop] = useState(-1);
  const looping = useRef(-1);
  const changeLoop = useCallback((index: number) => {
    // Media events can fire before React commits the new loop target.
    looping.current = index;
    setLoop(index);
  }, []);
  const seek = useCallback((index: number, pause = false) => {
    if (!subs[index] || !adapter.video) return;
    if (looping.current >= 0) changeLoop(pause ? -1 : index);
    adapter.seekTo(subs[index].start);
    if (pause) adapter.pause();
    else adapter.play();
  }, [adapter, subs, changeLoop]);

  useEffect(() => {
    let timer = 0;
    const sync = (event?: Event) => {
      window.clearTimeout(timer);
      const video = adapter.video;
      const available = Boolean(video);
      const paused = video?.paused ?? true;
      let time = video?.currentTime ?? NaN;
      const cue = subs[looping.current];
      if (cue && video && event?.target === video && event.type === 'seeking' &&
        (time < cue.start - 0.1 || time >= cue.end)) {
        changeLoop(-1);
      } else if (cue && video && !paused && !video.seeking && (time >= cue.end || time < cue.start - 0.1)) {
        adapter.seekTo(cue.start);
        time = cue.start;
      }
      const cursor = indexAt(subs, time);
      const active = cursor >= 0 && time < subs[cursor].end + 0.08 ? cursor : -1;
      set(prev => prev.active === active && prev.paused === paused && prev.available === available &&
        prev.cursor === cursor ? prev : { active, paused, available, cursor });
      // While playing, supplement the browser's sparse timeupdate events.
      if (!paused && (!document.hidden || cue)) timer = window.setTimeout(sync, cue ? 45 : 120);
    };

    const events = ['timeupdate', 'play', 'pause', 'seeking', 'seeked', 'loadedmetadata', 'emptied', 'visibilitychange', 'yt-navigate-finish'];
    events.forEach(event => document.addEventListener(event, sync, true));
    sync();
    return () => {
      window.clearTimeout(timer);
      events.forEach(event => document.removeEventListener(event, sync, true));
    };
  }, [subs, adapter, loop, changeLoop]);

  return { ...state, loop, changeLoop, seek };
}
