import { useCallback, useEffect, useState } from 'react';
import { fetchVocabularyPack } from '../api/client';
import { findPlan, localDate, packEntries, readWordSheet } from '../utils/weeklyPack';

async function readJSON(url, signal) {
  const response = await fetch(url, { signal, cache: 'no-store', mode: 'same-origin' });
  if (!response.ok) throw new Error('读取失败');
  return response.json();
}

async function loadPack(start, signal) {
  const boards = await readJSON('/knotodo/api/boards', signal);
  const plan = findPlan(boards.items, start, localDate());
  if (!plan) return { error: start ? '未找到这一周的计划' : '本周还没有学习计划' };

  const sheetUrl = new URL('words.json', new URL(plan.printUrl, window.location.origin));
  const rows = readWordSheet(await readJSON(sheetUrl, signal), plan);
  if (!rows.length) return { ...plan, error: '这一周没有安排词汇练习' };
  const { items } = await fetchVocabularyPack(plan.start, rows.map(({ category, word }) => ({ category, word })), signal);
  return { ...plan, entries: packEntries(rows, items) };
}

// Never persist a dated worksheet in the user's ordinary queues.
export function useWeeklyPack(request) {
  const start = request?.start;
  const [pack, setPack] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);
  useEffect(() => {
    if (start == null) {
      queueMicrotask(() => setPack(null));
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    loadPack(start, signal)
      .catch(() => ({ error: '词包读取失败，请检查周计划和练习卷' }))
      .then(result => {
        if (!signal.aborted) setPack({ ...result, requestedStart: start, attempt });
      });
    return () => controller.abort();
  }, [start, attempt]);

  const markReviewed = useCallback((category, file, date) => {
    setPack(current => {
      if (!current?.entries || date < current.start || date > current.end) return current;
      const entries = current.entries.map(item => item.category === category && item.file === file
        ? { ...item, reviewed: true } : item);
      return { ...current, entries };
    });
  }, []);
  const ready = request && pack?.requestedStart === start && pack.attempt === attempt;
  return { pack: ready ? pack : null, reload, markReviewed };
}
