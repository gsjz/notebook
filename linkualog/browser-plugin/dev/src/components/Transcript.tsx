import { useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LocateFixed, Pause, Play, Repeat1, Search, SkipBack, SkipForward, X } from 'lucide-react';
import type { CaptionTrack } from '../adapters/captionSource';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';
import { useVideoSync } from '../hooks/useVideoSync';
import SubtitleItem, { useAnalysis } from './SubtitleItem';
import { SubtitleSelection } from './SubtitleSelection';

interface Props {
  adapter: YouTubeAdapter;
  track: CaptionTrack;
  actions: ReactNode;
}

export default function Transcript({ adapter, track, actions }: Props) {
  const { subtitles: subs, source } = track;
  const list = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [follow, setFollow] = useState(true);
  const { active, cursor, paused, available, loop, changeLoop, seek: seekVideo } = useVideoSync(subs, adapter);
  const { entries, analyze, cancel } = useAnalysis(subs);
  const query = search.trim().toLowerCase();
  const indexes = useMemo(() => subs.map((_, i) => i).filter(i => !query || subs[i].text.toLowerCase().includes(query)), [query, subs]);
  const key = useCallback((i: number) => indexes[i], [indexes]);
  const rows = useVirtualizer({
    count: indexes.length,
    getScrollElement: () => list.current,
    estimateSize: () => 80,
    getItemKey: key,
    overscan: 5,
  });
  const pauseFollow = useCallback(() => setFollow(false), []);
  const following = !query && follow;
  useLayoutEffect(() => {
    if (!following) return;
    rows.scrollToIndex(Math.max(0, cursor), { align: 'center' });
  }, [cursor, following, rows]);
  useLayoutEffect(() => {
    if (query) rows.scrollToOffset(0);
  }, [rows, query]);

  const seek = useCallback((index: number, pause = false) => {
    seekVideo(index, pause);
    setFollow(true);
  }, [seekVideo]);

  const toggleLoop = () => {
    if (loop >= 0) changeLoop(-1);
    else {
      const index = Math.max(0, cursor);
      changeLoop(index);
      seek(index);
    }
  };

  return (
    <>
      <div className="ll-toolbar">
        <label className="ll-search">
          <Search />
          <input placeholder="搜索字幕" aria-label="搜索字幕" value={search}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setSearch('');
                event.currentTarget.blur();
              }
              if (event.key === 'Enter' && indexes.length && !event.nativeEvent.isComposing) seek(indexes[0]);
            }}
            onChange={event => setSearch(event.target.value)} />
          <span>{query ? indexes.length + '/' + subs.length : source + ' · ' + subs.length}</span>
          {search && <button type="button" title="清空搜索" onClick={() => setSearch('')}><X /></button>}
        </label>
        {actions}
      </div>
      <div className="ll-list" tabIndex={0} ref={list} onWheel={pauseFollow} onTouchMove={pauseFollow}
        onPointerDown={event => {
          const target = event.target as HTMLElement;
          if (target === list.current || target.closest('[data-cue],.ai-box')) pauseFollow();
        }}
        onKeyDown={event => {
          if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) pauseFollow();
        }}>
        {indexes.length === 0 && <div role="status" className="ll-no-match">没有匹配的字幕</div>}
        <div className="ll-scroll-area" style={{ height: rows.getTotalSize() }}>
          {rows.getVirtualItems().map(row => {
            const i = indexes[row.index];
            return (
              <div key={i} className="ll-row" data-index={row.index} ref={rows.measureElement} style={{ top: row.start }}>
                <SubtitleItem index={i} cue={subs[i]} query={query} active={active === i} seek={seek} result={entries[i]}
                  analyze={(index, retry) => { pauseFollow(); analyze(index, retry); }} cancel={cancel} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="ll-footer">
        <SubtitleSelection list={list} adapter={adapter} subs={subs} pauseFollow={pauseFollow} />
        <button type="button" disabled={!available || cursor <= 0} title="上一句" onClick={() => seek(cursor - 1)}><SkipBack /></button>
        <button type="button" disabled={!available} className="ll-play" title={paused ? '播放' : '暂停'}
          onClick={() => paused ? adapter.play() : adapter.pause()}>{paused ? <Play /> : <Pause />}</button>
        <button type="button" disabled={!available || cursor >= subs.length - 1} title="下一句" onClick={() => seek(cursor + 1)}><SkipForward /></button>
        <button type="button" disabled={!available} title={loop >= 0 ? '取消单句循环' : '单句循环'}
          aria-pressed={loop >= 0} onClick={toggleLoop}><Repeat1 /></button>
        <button type="button" className="ll-follow" aria-pressed={following} title={following ? '暂停跟随' : '回到当前字幕'}
          onClick={() => { setSearch(''); setFollow(!following); }}>
          <LocateFixed />{following ? '跟随中' : '回到当前'}
        </button>
      </div>
    </>
  );
}
