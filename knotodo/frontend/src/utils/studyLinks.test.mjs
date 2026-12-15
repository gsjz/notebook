import { test } from 'node:test'
import assert from 'node:assert/strict'
import { studyLinks, withoutPlanReturn } from './studyLinks.js'

const week = '2030-01-07'
const plan = `/daily/weekly/${week}/`
const day = plan + '?day=2030-01-13'
const summary = `/daily/summaries/${week}/`
const paper = `[练习](/daily/weekly/print/${week}/index.html?book=practice)`
const legacy = `[返回周计划](${day})`

test('both old and new review cards keep the summary without a duplicate plan shortcut', () => {
  for (const review of [day, summary]) {
    for (const suffix of ['', '\n\n' + legacy]) {
      const description = `${paper} · [周复盘](${review})${suffix}\n\n备注`
      const { links, notes } = studyLinks(description)
      assert.deepEqual(links.map(item => item.label), ['练习', '总结'])
      assert.equal(links[1].href, summary)
      assert.equal(notes, '备注')
    }
  }
})

test('only the board plan is omitted, keeping the worksheet, scoring link and answers', () => {
  const description = `${paper} · [本周计划](${plan}) · [词表](${day}#words) · [笔记](/public/notes/)`
  const checklist = [{ text: `[核对](/daily/weekly/print/${week}/index.html?book=answers)` }]
  const { links } = studyLinks(description, checklist, plan)
  assert.deepEqual(links.map(link => link.icon), ['paper', 'book', 'book', 'answer'])
  assert.equal(links[1].href, day + '#words')
})

test('remove the generated paragraph in the editor and preserve user notes and unrelated links', () => {
  const notes = `随笔 ${legacy}\n\n- ${legacy}\n\n    ${legacy}\n\n[返回周计划](${day}#words)`
  assert.equal(withoutPlanReturn(`${paper}\n\n${legacy}`, plan), paper)
  assert.equal(withoutPlanReturn(`${paper}\n\n${legacy}\n\n${notes}`, plan), `${paper}\n\n${notes}`)
  assert.equal(withoutPlanReturn(legacy, '/daily/weekly/2030-01-14/'), legacy)
  assert.equal(withoutPlanReturn(legacy, ''), legacy)
  assert.equal(withoutPlanReturn(notes, plan), notes)
})
