import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entriesForDay, findPlan, nextPackEntry, packEntries, readWordSheet, weekEnd } from './weeklyPack.js';

const plan = { week_start: '2024-12-31', plan_url: '/plan/', print_url: '/sheets/print.html' };
const word = (category, word) => ({ href: '/?'+ new URLSearchParams({ cat: category, word }) });

test('the active plan follows board dates, including year boundaries and non-Mondays', () => {
  assert.equal(weekEnd(plan.week_start), '2025-01-06');
  assert.equal(weekEnd('2024-11-31'), '');
  const boards = [{}, { ...plan, week_start: '2025-01-07' }, plan];
  assert.equal(findPlan(boards, '', '2025-01-06').start, plan.week_start);
  assert.equal(findPlan(boards, '', '2025-01-07').start, '2025-01-07');
  assert.equal(findPlan(boards, '', '2025-01-15'), null);
  assert.equal(findPlan(boards, plan.week_start, '2025-01-15').printUrl, plan.print_url);
  assert.equal(findPlan([{ ...plan, plan_url: '//other.example/' }], plan.week_start), null);
});

test('a printed example stays with its resolved entry, and each day keeps the original order', () => {
  const rows = readWordSheet({
    '2025-01-02': [word('two', 'carry on')],
    '2024-12-31': [{ ...word('one', 'carried on'), sentence: 'They carried on.' }, word('one', 'run')],
    '2024-12-30': [word('one', 'old')],
  }, findPlan([plan], plan.week_start));
  assert.deepEqual(rows.map(r => r.word), ['carried on', 'run', 'carry on']);
  const target = { category: 'two', file: 'carry-on.json', word: 'carry on', reviewed: true };
  const entries = packEntries(rows, [target, null, target]);
  assert.equal(entries[0].sentence, 'They carried on.');
  assert.equal(entries[0].id, 'two/carry-on.json');
  assert.equal(entries[1].number, 2);
  assert.equal(entries[1].missing, true);
  assert.equal(entriesForDay(entries).length, 2);
  assert.deepEqual(entriesForDay(entries, '2025-01-01'), []);
  assert.deepEqual(entriesForDay(entries, '2025-01-02'), [entries[2]]);
  assert.throws(() => packEntries(rows, []));
});

test('scores skip completed entries and stop when done, manual navigation allows revisiting', () => {
  const entries = [{ id: 'a' }, { id: 'b', missing: true }, { id: 'c', reviewed: true }, { id: 'd' }];
  assert.equal(nextPackEntry(entries, 'a', false).id, 'c');
  assert.equal(nextPackEntry(entries, 'a', true).id, 'd');
  assert.equal(nextPackEntry(entries, 'd', true).id, 'a');
  entries[0].reviewed = true;
  assert.equal(nextPackEntry(entries, 'd', true), undefined);
  assert.equal(nextPackEntry(entries, 'd', false).id, 'a');
  assert.equal(nextPackEntry([], 'a', false), undefined);
});
