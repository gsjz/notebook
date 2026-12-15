import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BookPlus, ListChecks, Captions, CaptionsOff, FileUp, LoaderCircle, Maximize, Minimize, PanelBottom,
  PanelRight, RefreshCw, Settings, X,
} from 'lucide-react';
import logo from '../../../../logo.svg?inline';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';
import { loadCaptions, type CaptionTrack } from '../adapters/captionSource';
import { parseSubtitleFile } from '../adapters/youtubeCaptions';
import { useVideoLayout } from '../hooks/useVideoLayout';
import { ConfigService } from '../services/configService';
import Transcript from './Transcript';
import { QUEUE_COUNT_EVENT, QUEUE_REQUEST_COUNT_EVENT, QUEUE_TOGGLE_EVENT } from '../services/vocabQueueStore';

interface Props {
  adapter: YouTubeAdapter;
  revision: number;
  openSettings: () => void;
  openWidget: () => void;
}

function QueueButton() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = (event: Event) => setCount((event as CustomEvent).detail?.pendingCount || 0);
    window.addEventListener(QUEUE_COUNT_EVENT, update);
    window.dispatchEvent(new Event(QUEUE_REQUEST_COUNT_EVENT));
    return () => window.removeEventListener(QUEUE_COUNT_EVENT, update);
  }, []);
  return (
    <button type="button" className="ll-queue" title="制卡队列" aria-label="制卡队列"
      onClick={() => window.dispatchEvent(new Event(QUEUE_TOGGLE_EVENT))}>
      <ListChecks />{count > 0 && <small>{Math.min(99, count)}</small>}
    </button>
  );
}

export default function VideoPanel(props: Props) {
  const { adapter, revision, openSettings, openWidget } = props;
  const layout = useVideoLayout(adapter, revision);
  const { dock, size, full, toggleCollapsed } = layout;
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const update = () => {
      const root = document.documentElement;
      setDark(root.hasAttribute('dark') || root.getAttribute('theme') === 'dark' ||
        (!root.hasAttribute('light') && !root.hasAttribute('theme') && matchMedia('(prefers-color-scheme: dark)').matches));
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dark', 'light', 'theme'] });
    return () => observer.disconnect();
  }, []);
  const launcher = (
    <button type="button" className="ll-launcher" onClick={toggleCollapsed} title="展开 Linkualog 字幕" aria-label="展开 Linkualog 字幕">
      <Captions size={20} /> 字幕
    </button>
  );

  const theme = ConfigService.get('theme_color');
  const style = {
    [dock === 'right' ? 'width' : 'height']: size,
    ...(theme !== '#000000' && {
      '--accent': `color-mix(in srgb, ${theme} 60%, var(--fg))`,
      '--active': 'color-mix(in srgb, var(--accent) 14%, var(--bg))',
    }),
    '--linkual-done': ConfigService.get('done_color'),
    '--linkual-error': ConfigService.get('error_color'),
  } as CSSProperties;

  return (
    <>
      {layout.collapsed && launcher}
      <aside hidden={layout.collapsed} onKeyDown={e => {
        if (e.key === 'Escape' && !e.defaultPrevented && full) layout.toggleFull();
      }} className={'ll-panel ll-' + dock} style={style} data-dark={dark || full} aria-label="Linkualog 字幕">
        <div className="ll-resizer" role="separator" tabIndex={0} title="拖动调整面板大小" aria-label="调整面板大小"
          aria-valuenow={size} aria-orientation={dock === 'right' ? 'vertical' : 'horizontal'} {...layout.resizeProps} />
        <div className="ll-header">
          <img src={logo} width="24" height="24" alt="" />
          <strong>Linkualog</strong>
          <button type="button" onClick={openWidget} title="手动收词" aria-label="手动收词"><BookPlus /></button>
          <QueueButton />
          {!layout.narrow && (
            <button type="button" onClick={layout.toggleDock} title={dock === 'right' ? '移到底部' : '移到右侧'}>
              {dock === 'right' ? <PanelBottom /> : <PanelRight />}
            </button>
          )}
          {layout.canExpand && (
            <button type="button" onClick={layout.toggleFull} title={full ? '退出网页全屏' : '网页全屏'}>
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
          <button type="button" onClick={openSettings} title="全局设置" aria-label="全局设置"><Settings /></button>
          <button type="button" onClick={toggleCollapsed} title="收起字幕" aria-label="收起字幕"><X /></button>
        </div>
        <VideoCaptions key={adapter.page.id} adapter={adapter} collapsed={layout.collapsed} />
      </aside>
    </>
  );
}

function VideoCaptions({ adapter, collapsed }: { adapter: YouTubeAdapter; collapsed: boolean }) {
  const [track, setTrack] = useState<CaptionTrack | null>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const loaded = Boolean(track);
  const fileId = useRef(0);
  const [fileVersion, setFileVersion] = useState(0);

  useEffect(() => {
    if (loaded || collapsed) return;
    return loadCaptions(adapter, setTrack, attempt > 0);
  }, [adapter, attempt, loaded, collapsed]);

  const retry = () => {
    fileId.current++;
    setError('');
    setTrack(undefined);
    setAttempt(n => n + 1);
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    const id = ++fileId.current;
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('请选择小于 8 MB 的字幕文件');
      const subtitles = parseSubtitleFile(await file.text());
      if (!subtitles.length) throw new Error('未读到时间轴，请检查字幕文件');
      if (fileId.current !== id) return;
      setError('');
      setFileVersion(id);
      setTrack({ subtitles, source: '本地字幕' });
    } catch (err) {
      if (fileId.current === id) setError(err instanceof Error ? err.message : '读取文件失败');
    }
  };
  if (collapsed) return null;
  const importButton = (
    <button type="button" onClick={() => input.current?.click()} title="导入本地字幕" aria-label="导入本地字幕">
      <FileUp />{!track && '导入字幕'}
    </button>
  );

  return (
    <>
      <input type="file" hidden ref={input} accept=".srt,.vtt,.json,.json3,.xml" onChange={event => {
        void importFile(event.currentTarget.files?.[0]);
        event.currentTarget.value = '';
      }} />
      {error && <div className="ll-error" role="alert">{error}</div>}
      {track ? (
        <Transcript key={attempt + '-' + fileVersion} adapter={adapter} track={track}
          actions={<>{importButton}<button type="button" onClick={retry} title="重新获取在线字幕"><RefreshCw /></button></>} />
      ) : (
        <div className="ll-empty" role="status">
          {track === undefined ? <LoaderCircle className="ll-busy" /> : <CaptionsOff />}
          <strong>{track === undefined ? '正在读取英语字幕…' : '暂未获取到英语字幕'}</strong>
          <span>可在 YouTube 开启英语字幕，或导入本地 SRT、VTT 文件。</span>
          <div>
            {track === null && <button type="button" onClick={retry}><RefreshCw />重试</button>}
            {importButton}
          </div>
        </div>
      )}
    </>
  );
}
