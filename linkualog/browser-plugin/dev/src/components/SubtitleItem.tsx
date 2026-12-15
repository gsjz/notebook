import { memo, useEffect, useRef, useState } from 'react';
import { ChevronUp, MapPin, RefreshCw, Sparkles, Square } from 'lucide-react';
import { fetchLlmStream } from '../services/llmApi';
import type { Subtitle } from '../types';
import { ConfigService } from '../services/configService';
import { formatTime } from '../hooks/useVideoSync';
import ArticleMarkdown from './ArticleMarkdown';

export function contextRadius() {
  const n = parseInt(ConfigService.get('api_ctxSize'), 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(10, n)) : 2;
}

interface Analysis {
  content: string;
  status: 'loading' | 'done' | 'error';
  expanded: boolean;
}

export function useAnalysis(subs: Subtitle[]) {
  const [entries, setEntries] = useState<Record<number, Analysis>>({});
  const requests = useRef(new Map<number, () => void>());

  useEffect(() => {
    const active = requests.current;
    return () => {
      active.forEach(abort => abort());
      active.clear();
    };
  }, []);

  const analyze = (index: number, retry = false) => {
    const update = (patch: Partial<Analysis>, chunk = '') => setEntries(prev => {
      const old = prev[index];
      return { ...prev, [index]: { ...old, content: (old?.content || '') + chunk, ...patch } };
    });
    if (entries[index] && !retry) {
      update({ expanded: !entries[index].expanded });
      return;
    }
    const apiKey = ConfigService.get('api_key').trim();
    if (!apiKey) {
      update({ status: 'error', content: '请先在全局设置中填写 API Key。', expanded: true });
      return;
    }
    const radius = contextRadius();
    const first = Math.max(0, index - radius);
    const context = subs.slice(first, index + radius + 1)
      .map((sub, i) => (first + i === index ? '【目标字幕】' : '【上下文】') + sub.text).join('\n');
    update({ content: '', status: 'loading', expanded: true });
    const { abort } = fetchLlmStream({
      apiKey, apiUrl: ConfigService.get('api_url').trim(), apiModel: ConfigService.get('api_model').trim(),
      systemPrompt: ConfigService.get('api_prompt'), timeoutSec: parseInt(ConfigService.get('api_timeout'), 10) || 60,
      userPrompt: '请结合上下文解释目标字幕。\n' + context,
      onData: text => update({}, text),
      onError: error => {
        if (error === 'ABORTED') return;
        requests.current.delete(index);
        update({ status: 'error', content: error });
      },
      onDone: () => {
        requests.current.delete(index);
        update({ status: 'done' });
      },
    });
    requests.current.set(index, abort);
  };

  const cancel = (index: number) => {
    requests.current.get(index)?.();
    requests.current.delete(index);
    setEntries(prev => ({ ...prev, [index]: { content: '已停止解析', expanded: true, status: 'error' } }));
  };
  return { entries, analyze, cancel };
}

interface Props {
  cue: Subtitle;
  index: number;
  active: boolean;
  query: string;
  result?: Analysis;
  seek: (index: number, pause?: boolean) => void;
  analyze: (index: number, retry?: boolean) => void;
  cancel: (index: number) => void;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const pos = query ? text.toLowerCase().indexOf(query) : -1;
  return pos < 0 ? text : <>{text.slice(0, pos)}<mark>{text.slice(pos, pos + query.length)}</mark>{text.slice(pos + query.length)}</>;
}

export default memo(function SubtitleItem({ cue, index, active, query, result, seek, analyze, cancel }: Props) {
  const time = formatTime(cue.start);
  const loading = result?.status === 'loading';
  return (
    <div className="ll-cue" aria-current={active ? 'true' : undefined}>
      <div className="ll-cue-tools">
        <button type="button" className="ll-time" title={'从 ' + time + ' 播放'} onClick={() => seek(index)}>{time}</button>
        <button type="button" className="ll-pin" title="定位并暂停" onClick={() => seek(index, true)}><MapPin /></button>
      </div>
      <div className="ll-text" data-cue={index} lang="en"><Highlight text={cue.text} query={query} /></div>
      <button type="button" className="ll-parse" data-status={result?.status} title={result?.expanded ? '收起解析' : '解析字幕'}
        onClick={() => analyze(index)} aria-expanded={Boolean(result?.expanded)}>
        {result?.expanded ? <ChevronUp /> : <Sparkles />}
      </button>
      {result?.expanded && (
        <div className="ai-box" data-status={result.status}>
          <button type="button" title={loading ? '停止解析' : '重新解析'} onClick={() => loading ? cancel(index) : analyze(index, true)}>
            {loading ? <Square /> : <RefreshCw />}
          </button>
          <ArticleMarkdown text={result.content || (loading ? '解析中…' : '未收到解析结果')} mode="block" />
        </div>
      )}
    </div>
  );
});
