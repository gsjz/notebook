import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import WeeklyPack from './WeeklyPack';
import UiIcon from './UiIcon.jsx';
import { QUEUE_LABELS } from '../hooks/useVocabularyQueues.js';

const SCORE_OPTIONS = [
  { emoji: '😢', label: '忘了' },
  { emoji: '🙁', label: '吃力' },
  { emoji: '😐', label: '想起' },
  { emoji: '🙂', label: '记住' },
  { emoji: '😊', label: '牢固' },
  { emoji: '😄', label: '熟练' },
];

const TABS = [
  { key: 'random', label: '随机' },
  { key: 'manual', label: '顺序' },
  { key: 'todo', label: '待处理' },
  { key: 'preprocess', label: '预处理' },
];

const NAV_QUEUES = new Set(['random', 'manual', 'todo']);
const MOBILE_QUERY = '(max-width: 1180px)';
const SCORE_AUTO_NEXT_STORAGE_KEY = 'linkualog:vocab-queue-score-auto-next';

const statusLabel = (item) => {
  const explicit = String(item?.stageLabel || item?.statusLabel || '').trim();
  if (explicit && explicit.toLowerCase() !== 'ready') return explicit;
  const status = String(item?.status || '').trim();
  if (status === 'queued') return '等待';
  if (status === 'running') return '进行中';
  if (status === 'locked') return '锁定';
  if (status === 'success' || status === 'done') return '完成';
  if (status === 'error') return '失败';
  if (status === 'skipped') return '已跳过';
  return status && status.toLowerCase() !== 'ready' ? status : '';
};

const useIsMobileQueueDock = () => {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches
  ));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia(MOBILE_QUERY);
    const handleChange = () => setIsMobile(media.matches);
    handleChange();
    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  }, []);

  return isMobile;
};

const latestReviewLabel = (actions) => {
  if (actions?.loadingDetail) return '正在切换词条';
  const score = actions?.latestScore;
  if (score === 0 || score) return `最近 ${score}/5`;
  return actions?.hasDetail ? '尚未打分' : '尚未选择词条';
};

const normalizeFile = (value) => {
  const file = String(value || '').trim();
  if (!file) return '';
  return file.endsWith('.json') ? file : `${file}.json`;
};

const buildQueueEntryId = (category, file) => {
  const normalizedCategory = String(category || '').trim();
  const normalizedFile = normalizeFile(file);
  return normalizedCategory && normalizedFile ? `${normalizedCategory}/${normalizedFile}` : '';
};

const escapeSelectorValue = (value) => {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
  return String(value || '').replace(/["\\]/g, '\\$&');
};

export default function VocabularyQueueDock({
  weeklyPack,
  weekDay,
  onWeekDayChange,
  onReloadWeek,
  activeQueue,
  nextQueue,
  collapsed,
  mobileSheet,
  queues,
  cursor,
  todoIds,
  currentEntryActions,
  settingsOpen = false,
  onActiveQueueChange,
  onNextQueueChange,
  onCollapsedChange,
  onMobileSheetChange,
  onSelectEntry,
  onNextEntry,
  onAddToTodo,
  onRemoveTodo,
  onClearTodo,
  studyMode = 'random',
  onStudyModeChange,
  controlsHostRef,
  prefetchLabel = '预生成',
  prefetchTitle = '预生成当前范围内的整理和连接建议',
  prefetchDisabled = false,
  onPrefetchVisible,
}) {
  const dockRef = useRef(null);
  const queueListRef = useRef(null);
  const queueScrollTopRef = useRef({});
  const previousActiveQueueRef = useRef(activeQueue);
  const previousQueueListVisibleRef = useRef(false);
  const lastCurrentEntryIdRef = useRef(null);
  const pendingRevealEntryIdRef = useRef('');
  const revealNextCurrentEntryRef = useRef(false);
  const [scoreAutoNext, setScoreAutoNext] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem(SCORE_AUTO_NEXT_STORAGE_KEY) !== 'false';
  });
  const isMobile = useIsMobileQueueDock();
  const currentQueue = Array.isArray(queues?.[activeQueue]) ? queues[activeQueue] : [];
  const inWeek = activeQueue === 'week';
  const canAddVisible = !inWeek && activeQueue !== 'todo' && currentQueue.length > 0;
  const prefetchBlockedByPreprocessQueue = activeQueue === 'preprocess';
  const currentCursor = Number(cursor?.[activeQueue] || 0);
  const actions = currentEntryActions || {};
  const currentEntryId = buildQueueEntryId(actions.category, actions.file);
  const canNavigate = inWeek
    ? currentQueue.some(item => !item.missing && item.id !== currentEntryId)
    : NAV_QUEUES.has(nextQueue) && queues?.[nextQueue]?.length > 0;
  const hasCurrentEntry = Boolean(actions?.hasDetail) && (!inWeek || currentQueue.some(item => !item.missing && item.id === currentEntryId));
  const entryBusy = Boolean(actions?.loadingDetail);
  const currentEntrySource = actions.queueSource;
  const activeQueueHasCurrentEntry = Boolean(
    currentEntryId
    && currentEntrySource === activeQueue
    && currentQueue.some((item) => item.id === currentEntryId),
  );
  const latestScore = actions?.latestScore;
  const scoreStatusLabel = actions.savingScore ? '保存中' : latestReviewLabel(actions);
  const weekPosition = inWeek ? currentQueue.findIndex(item => item.id === currentEntryId) + 1 : 0;
  const weekLabel = weeklyPack?.error || (!weeklyPack ? '正在读取词包…' : (
    currentQueue.length ? `本周词包 · ${weekPosition}/${currentQueue.length}` : '当天没有词汇练习'
  ));
  const resolvedMobileSheet = mobileSheet === 'expanded' ? 'expanded' : 'compact';
  const mobileExpanded = isMobile && resolvedMobileSheet === 'expanded';
  const queueListVisible = !isMobile || mobileExpanded;

  useEffect(() => {
    if (collapsed) onCollapsedChange?.(false);
  }, [collapsed, onCollapsedChange]);

  const rememberQueueScroll = useCallback(() => {
    const node = queueListRef.current;
    if (!node) return;
    queueScrollTopRef.current[activeQueue] = node.scrollTop;
  }, [activeQueue]);

  const restoreQueueScroll = useCallback(() => {
    const node = queueListRef.current;
    if (!node) return;
    const savedTop = Number(queueScrollTopRef.current[activeQueue] || 0);
    const maxTop = Math.max(0, node.scrollHeight - node.clientHeight);
    node.scrollTop = Math.max(0, Math.min(savedTop, maxTop));
  }, [activeQueue]);

  useLayoutEffect(() => {
    const queueChanged = previousActiveQueueRef.current !== activeQueue;
    const becameVisible = !previousQueueListVisibleRef.current && queueListVisible;
    previousActiveQueueRef.current = activeQueue;
    previousQueueListVisibleRef.current = queueListVisible;
    if (!queueListVisible || (!queueChanged && !becameVisible)) return undefined;

    restoreQueueScroll();
    const frame = typeof window !== 'undefined' ? window.requestAnimationFrame?.(restoreQueueScroll) : null;
    return () => {
      if (frame) window.cancelAnimationFrame?.(frame);
    };
  }, [activeQueue, queueListVisible, restoreQueueScroll]);

  useEffect(() => {
    if (lastCurrentEntryIdRef.current === null) {
      lastCurrentEntryIdRef.current = currentEntryId || '';
      return;
    }
    if (!currentEntryId) {
      lastCurrentEntryIdRef.current = '';
      return;
    }
    if (lastCurrentEntryIdRef.current === currentEntryId) return;
    lastCurrentEntryIdRef.current = currentEntryId;
    const shouldReveal = revealNextCurrentEntryRef.current || pendingRevealEntryIdRef.current === currentEntryId;
    revealNextCurrentEntryRef.current = false;
    pendingRevealEntryIdRef.current = '';
    if ((!shouldReveal && !inWeek) || !queueListVisible || !activeQueueHasCurrentEntry) return;
    const node = queueListRef.current;
    const itemNode = node?.querySelector?.(`[data-queue-entry-id="${escapeSelectorValue(currentEntryId)}"]`);
    itemNode?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    queueScrollTopRef.current[activeQueue] = node?.scrollTop || 0;
  }, [activeQueue, activeQueueHasCurrentEntry, currentEntryId, queueListVisible, inWeek]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SCORE_AUTO_NEXT_STORAGE_KEY, scoreAutoNext ? 'true' : 'false');
  }, [scoreAutoNext]);

  const openWeek = () => {
    rememberQueueScroll();
    onActiveQueueChange(inWeek ? null : 'week');
  };

  const toggleMobileSheet = () => {
    if (!isMobile) return;
    onMobileSheetChange?.(resolvedMobileSheet === 'expanded' ? 'compact' : 'expanded');
  };

  const closeMobileSheet = () => {
    if (!isMobile) return;
    onMobileSheetChange?.('compact');
  };

  const handleSelectQueueEntry = (item) => {
    pendingRevealEntryIdRef.current = String(item?.id || '').trim();
    onSelectEntry?.(item);
    closeMobileSheet();
  };

  const scoreScope = useRef(null);
  useLayoutEffect(() => {
    scoreScope.current = { activeQueue, nextQueue, weekDay };
  }, [activeQueue, nextQueue, weekDay]);

  const handleScoreClick = async (score) => {
    if (!hasCurrentEntry || entryBusy || actions.savingScore) return;
    if (typeof actions.onSubmitScore !== 'function') return;
    const scope = scoreScope.current;
    const saved = await Promise.resolve(actions.onSubmitScore?.(score, { autoAdvance: false }));
    if (saved === false || scope !== scoreScope.current) return;
    if (scoreAutoNext && canNavigate) {
      revealNextCurrentEntryRef.current = true;
      onNextEntry?.(true);
    }
  };

  const dockClassName = [
    'vocab-queue-dock',
    isMobile ? 'is-mobile-sheet' : 'is-desktop-fixed',
    isMobile ? `is-${resolvedMobileSheet}` : '',
    settingsOpen && !inWeek ? 'has-expanded-settings' : '',
    inWeek ? 'is-week' : '',
  ].filter(Boolean).join(' ');

  return (
    <>
      {mobileExpanded ? (
        <button
          type="button"
          className="vocab-queue-sheet-backdrop"
          aria-label="关闭队列详情"
          onClick={closeMobileSheet}
        />
      ) : null}
      <aside
        ref={dockRef}
        className={dockClassName}
        aria-label="词条队列"
        aria-expanded={isMobile ? mobileExpanded : undefined}
      >
        <div className="vocab-queue-dock-head">
          {isMobile ? (
            <button
              type="button"
              className="vocab-queue-sheet-toggle"
              onClick={toggleMobileSheet}
              aria-label={mobileExpanded ? '收起队列详情' : '展开队列详情'}
              data-tooltip={mobileExpanded ? '收起队列详情' : '展开队列详情'}
            >
              <UiIcon name={mobileExpanded ? 'chevron-down' : 'list'} size={15} />
            </button>
          ) : null}
          <div
            className="vocab-queue-title"
            onClick={isMobile ? toggleMobileSheet : undefined}
            onKeyDown={(event) => {
              if (!isMobile || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              toggleMobileSheet();
            }}
            role={isMobile ? 'button' : undefined}
            tabIndex={isMobile ? 0 : undefined}
          >
            <strong><UiIcon name="notebook" size={18} />复习队列</strong>
            {inWeek ? null : <span>{QUEUE_LABELS[nextQueue] || '未设置'}</span>}
          </div>
          <button type="button" className="week-pack-open" aria-pressed={inWeek}
            aria-label={inWeek ? '退出本周词包' : '本周词包'}
            onClick={openWeek}>
            <UiIcon name="calendar" size={14} />本周词包
            {inWeek && <UiIcon name="close" size={13} />}
          </button>
        </div>

        <>
          <div className="vocab-queue-current">
            <div className="vocab-queue-current-head">
              <div className="vocab-queue-current-title">
                <strong>{inWeek && !weekPosition ? '本周词包' : actions.word || actions.file || '当前词条'}</strong>
                <span>{inWeek ? weekLabel : hasCurrentEntry || entryBusy ? (actions.categoryLabel || actions.category || '目录') : '选择词条后可在这里处理'}</span>
              </div>
              <div className="vocab-queue-current-meta">
                <div
                  className="vocab-queue-current-status"
                  aria-label={scoreStatusLabel}
                  data-tooltip={scoreStatusLabel}
                >
                  <span>{scoreStatusLabel}</span>
                </div>
                <label
                  className="vocab-queue-auto-next-toggle"
                  aria-label="打分后下一个"
                  data-tooltip="打分保存成功后跳到下一个词条"
                >
                  <input
                    type="checkbox"
                    checked={scoreAutoNext}
                    onChange={(event) => setScoreAutoNext(event.target.checked)}
                  />
                  <span className="vocab-queue-auto-next-switch" aria-hidden="true">
                    <span />
                  </span>
                  <span>打分后下一个</span>
                </label>
              </div>
            </div>
            <div className="vocab-queue-score-grid" role="group" aria-label="本次打分">
              {SCORE_OPTIONS.map(({ emoji, label }, score) => (
                <button
                  key={score}
                  type="button"
                  className={`vocab-queue-score-button${latestScore === score ? ' is-latest' : ''}`}
                  onClick={() => { void handleScoreClick(score); }}
                  disabled={!hasCurrentEntry || entryBusy || actions.savingScore}
                  aria-pressed={latestScore === score}
                  aria-label={`${score}: ${label}`}
                >
                  <span className="vocab-queue-score-emoji" aria-hidden="true">{emoji}</span>
                </button>
              ))}
            </div>
            <div className="vocab-queue-current-actions">
              <button
                type="button"
                className={`vocab-queue-current-action${actions.marked ? ' is-active' : ''}`}
                onClick={() => actions.onToggleMarked?.()}
                disabled={!hasCurrentEntry || entryBusy || actions.savingMarked}
                aria-label={actions.marked ? '已标记' : '标记'}
                data-tooltip={actions.marked ? '已标记' : '标记'}
              >
                <UiIcon name="star" size={14} />
                <span>{actions.savingMarked ? '保存中' : (actions.marked ? '已标记' : '标记')}</span>
              </button>
              <button
                type="button"
                className="vocab-queue-current-action is-danger"
                onClick={() => actions.onDelete?.()}
                disabled={!hasCurrentEntry || entryBusy || actions.savingMarked}
                aria-label="删除"
                data-tooltip="删除"
              >
                <UiIcon name="trash" size={14} />
                <span>删除</span>
              </button>
              <button
                type="button"
                className="vocab-queue-current-action is-primary"
                onClick={() => onNextEntry(false)}
                onPointerDown={() => {
                  revealNextCurrentEntryRef.current = true;
                }}
                disabled={!canNavigate}
                aria-label="下一个"
                data-tooltip="下一个"
              >
                <UiIcon name={inWeek ? "play" : "shuffle"} size={14} />
                <span>下一个</span>
              </button>
              {isMobile && !mobileExpanded && (
                <button type="button" className="vocab-queue-current-action week-pack-compact"
                  aria-label={inWeek ? '选择词包日期' : '本周词包'} onClick={inWeek ? toggleMobileSheet : openWeek}>
                  <UiIcon name="calendar" size={15} />
                  <span>{inWeek ? '日期' : '本周'}</span>
                </button>
              )}
              {isMobile && !mobileExpanded ? (
                <button
                  type="button"
                  className="vocab-queue-current-action vocab-queue-mobile-sheet-toggle"
                  onClick={toggleMobileSheet}
                  aria-label="展开队列详情"
                  data-tooltip="展开队列详情"
                >
                  <UiIcon name="list" size={14} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="vocab-queue-control-panel" aria-label="词池筛选和队列操作">
            {!inWeek && <div className="vocab-queue-controls-host" ref={controlsHostRef} />}
            {inWeek && <WeeklyPack pack={weeklyPack} items={currentQueue} day={weekDay}
              onDayChange={onWeekDayChange} onReload={onReloadWeek} />}
          </div>

          <div className="vocab-queue-tab-action-row">
            <div className="vocab-queue-tabs" role="tablist" aria-label="队列类型">
              {TABS.map((tab) => {
                const count = Array.isArray(queues?.[tab.key]) ? queues[tab.key].length : 0;
                const active = activeQueue === tab.key;
                const currentSource = currentEntrySource === tab.key;
                const tabTitle = `${tab.label}队列 · ${count}`;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    className={`vocab-queue-tab${active ? ' is-active' : ''}${studyMode === tab.key ? ' is-study-mode' : ''}${currentSource ? ' is-current-source' : ''}`}
                    onClick={() => {
                      rememberQueueScroll();
                      onActiveQueueChange(tab.key);
                    }}
                    role="tab"
                    aria-selected={active}
                    aria-label={tabTitle}
                    data-tooltip={tabTitle}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            {!inWeek && <button
              type="button"
              className="vocab-queue-control-button vocab-queue-prefetch-button"
              aria-label={prefetchBlockedByPreprocessQueue ? '预处理队列只展示预处理状态' : '预生成当前范围内的整理和连接建议'}
              data-tooltip={prefetchBlockedByPreprocessQueue ? '预处理队列只展示状态，切回随机、顺序或待处理后再预生成' : prefetchTitle}
              onClick={() => {
                if (prefetchBlockedByPreprocessQueue) return;
                onPrefetchVisible?.();
              }}
              disabled={prefetchDisabled || prefetchBlockedByPreprocessQueue}
            >
              <UiIcon name="sparkles" size={14} />
              <span>{prefetchLabel}</span>
            </button>}
          </div>

          <div className="vocab-queue-actions">
            {inWeek ? (
              <span className="vocab-queue-hint">{currentQueue.length > 0 && '按卷面顺序复习'}</span>
            ) : NAV_QUEUES.has(activeQueue) ? (
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  onNextQueueChange(activeQueue);
                  if (activeQueue === 'random' || activeQueue === 'manual') {
                    onStudyModeChange?.(activeQueue);
                  }
                }}
                disabled={nextQueue === activeQueue}
              >
                {nextQueue === activeQueue ? '当前复习来源' : '设为复习来源'}
              </button>
            ) : (
              <span className="vocab-queue-hint">预处理队列只展示状态</span>
            )}
            {canAddVisible ? (
              <button type="button" className="ghost" onClick={() => onAddToTodo(currentQueue)}>
                <UiIcon name="plus" size={13} />全部加入待处理
              </button>
            ) : null}
            {activeQueue === 'todo' && currentQueue.length ? (
              <button type="button" className="ghost" onClick={onClearTodo}>
                清空
              </button>
            ) : null}
          </div>

          <div
            ref={queueListRef}
            className="vocab-queue-list"
            role="list"
            onScroll={rememberQueueScroll}
          >
            {currentQueue.length ? currentQueue.map((item, index) => {
              const activeCursor = !inWeek && activeQueue !== 'preprocess' && index === currentCursor;
              const currentEntry = activeQueueHasCurrentEntry && item.id === currentEntryId;
              const inTodo = todoIds?.has?.(item.id);
              const itemStatus = item.missing ? '未找到' : item.reviewed ? '已评分' : statusLabel(item);
              return (
                <div
                  key={`${activeQueue}-${item.id}-${item.addedAt || ''}`}
                  className={`vocab-queue-item is-${item.status || 'ready'}${activeCursor ? ' is-cursor' : ''}${currentEntry ? ' is-current-entry' : ''}`}
                  role="listitem"
                  data-queue-entry-id={item.id}
                >
                  <button
                    type="button"
                    className="vocab-queue-item-main"
                    disabled={item.missing}
                    onClick={() => handleSelectQueueEntry(item)}
                    data-tooltip={item.missing ? '词条已移除或无法读取' : `${item.category} / ${item.file}`}
                  >
                    {inWeek && <span className="week-pack-number">{index + 1}</span>}
                    <span className="vocab-queue-word">{item.word || item.file}</span>
                    <span className="vocab-queue-item-details">
                      <span className="vocab-queue-meta">{item.category}</span>
                      {itemStatus ? <span className="vocab-queue-status">{itemStatus}</span> : null}
                    </span>
                  </button>
                  {activeQueue === 'todo' ? (
                    <button
                      type="button"
                      className="vocab-queue-icon-button"
                      onClick={() => onRemoveTodo(item.id)}
                      aria-label="从处理队列移除"
                      data-tooltip="移除"
                    >
                      <UiIcon name="trash" size={14} />
                    </button>
                  ) : !item.missing ? (
                    <button
                      type="button"
                      className="vocab-queue-icon-button"
                      onClick={() => onAddToTodo([item])}
                      disabled={inTodo}
                      aria-label={inTodo ? '已在处理队列' : '加入处理队列'}
                      data-tooltip={inTodo ? '已在处理队列' : '加入处理队列'}
                    >
                      <UiIcon name={inTodo ? 'check' : 'plus'} size={14} />
                    </button>
                  ) : null}
                </div>
              );
            }) : (
              !inWeek && <div className="vocab-queue-empty">当前队列为空</div>
            )}
          </div>
        </>
      </aside>
    </>
  );
}
