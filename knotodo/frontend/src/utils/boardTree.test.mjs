import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boardLabel, boardTree, folderPaths, isCurrentWeek } from './boardTree.js'

test('folders preserve root boards and distinguish identical subfolder names', () => {
  const root = { title: 'Inbox' }
  const a = { title: 'Notes', folder: 'A/Ideas' }
  const b = { title: 'Notes', folder: 'B/Ideas' }
  const child = { title: 'Draft', folder: 'A/Ideas/Topic' }
  const tree = boardTree([root, b, child, a])
  assert.deepEqual(folderPaths(tree), ['A', 'A/Ideas', 'A/Ideas/Topic', 'B', 'B/Ideas'])
  assert.deepEqual(tree.boards, [root])
  assert.deepEqual(tree.folders[0].folders[0].boards, [a])
  assert.deepEqual(tree.folders[1].folders[0].boards, [b])
})

test('sort weeks by start date and keep custom titles intact', () => {
  const a = { title: 'Plans · 2029-12-31', folder: 'Plans', week_start: '2029-12-31' }
  const b = { title: 'Custom', folder: 'Plans', week_start: '2030-01-07' }
  assert.deepEqual(boardTree([a, b]).folders[0].boards, [b, a])
  assert.equal(boardLabel(a), '2029.12.31 – 2030.01.06')
  assert.equal(boardLabel(b), b.title)
  assert.equal(boardLabel({ ...b, title: b.week_start }), '2030.01.07 – 01.13')
  assert.equal(isCurrentWeek(a, '2029-12-30'), false)
  assert.equal(isCurrentWeek(a, '2029-12-31'), true)
  assert.equal(isCurrentWeek(a, '2030-01-06'), true)
  assert.equal(isCurrentWeek(a, '2030-01-07'), false)
  assert.equal(isCurrentWeek(b, '2030-01-07'), true)
  assert.equal(isCurrentWeek({}, '2030-01-07'), false)
})
