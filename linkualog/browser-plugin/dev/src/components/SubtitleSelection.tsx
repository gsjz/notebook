import { useEffect, useState, type RefObject } from 'react';
import { BadgePlus } from 'lucide-react';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';
import type { Subtitle } from '../types';
import { enqueueVocabTask } from '../services/vocabQueueStore';
import { contextRadius } from './SubtitleItem';

type SelectionRoot = ShadowRoot & { getSelection?(): Selection | null };

function capture(list: HTMLElement) {
  const root = list.getRootNode() as SelectionRoot;
  const selection = root.getSelection?.() || document.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  let range: StaticRange | Range = selection.getRangeAt(0);
  // A document selection may be retargeted to the shadow host.
  if (!list.contains(range.startContainer) && selection.getComposedRanges) {
    try { range = selection.getComposedRanges({ shadowRoots: [root] })[0] || range; } catch {}
  }
  const startElement = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer as Element
    : range.startContainer.parentElement;
  const endElement = range.endContainer.nodeType === Node.ELEMENT_NODE
    ? range.endContainer as Element
    : range.endContainer.parentElement;
  const line = startElement?.closest<HTMLElement>('[data-cue]');
  if (!line || !list.contains(line) || !line.contains(endElement)) return null;
  const text = selection.toString().replace(/\s+/g, ' ').trim();
  if (text.length > 80 || !/[\p{L}\p{N}]/u.test(text)) return null;
  return { text, index: Number(line.dataset.cue), selection };
}

interface Props {
  list: RefObject<HTMLDivElement | null>;
  adapter: YouTubeAdapter;
  subs: Subtitle[];
  pauseFollow: () => void;
}

export function SubtitleSelection({ list, adapter, subs, pauseFollow }: Props) {
  const [selected, setSelected] = useState<ReturnType<typeof capture>>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const container = list.current!;
    const root = container.getRootNode();
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const result = capture(container);
        if (result) pauseFollow();
        setSelected(result);
      }, 50);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('selectionchange', update);
    root.addEventListener('selectionchange', update);
    container.addEventListener('pointerup', update);
    window.addEventListener('keydown', escape);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', update);
      root.removeEventListener('selectionchange', update);
      container.removeEventListener('pointerup', update);
      window.removeEventListener('keydown', escape);
    };
  }, [list, pauseFollow]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 2000);
    return () => clearTimeout(timer);
  }, [message]);

  const save = () => {
    if (!selected) return;
    const { index, text, selection } = selected;
    const radius = contextRadius();
    try {
      enqueueVocabTask({
        word: text,
        context: subs.slice(Math.max(0, index - radius), index + radius + 1).map(sub => sub.text).join(' '),
        source: adapter.title,
        youtube: { url: 'https://www.youtube.com/watch?v=' + adapter.page.id, timestamp: Math.floor(subs[index].start) },
      });
      setMessage('已加入制卡队列');
      selection.removeAllRanges();
      setSelected(null);
    } catch { setMessage('加入失败，请检查脚本存储权限'); }
  };

  if (message) return <div className="ll-message" role="status">{message}</div>;
  return selected && (
    <button className="ll-save" type="button" onPointerDown={event => event.preventDefault()} onClick={save}>
      <BadgePlus /> 收词 <strong>{selected.text}</strong>
    </button>
  );
}
