import { fromMarkdown } from 'mdast-util-from-markdown'

function shortcut(node) {
  if (node.type !== 'link' || node.children.length !== 1 || node.children[0].type !== 'text') return null
  const { url: href } = node
  if (!/^\/(?:daily|public|private|linkualog)\//.test(href)) return null
  const title = node.children[0].value
  const [address, hash] = href.split('#')
  const [path, query] = address.split('?')
  const params = new URLSearchParams(query)
  const link = (icon, label) => ({ icon, label, href, title })
  if (path.startsWith('/daily/weekly/print/')) {
    if (params.get('book') === 'answers') return link('answer', '答案册')
    if (params.get('book') === 'practice') {
      const page = title.match(/第\s*(\d{1,2}(?:[–-]\d{1,2})?)\s*页/)?.[1] || hash?.match(/^page=(\d{1,2})$/)?.[1]
      return link('paper', page ? 'P' + page : '练习')
    }
  }
  if (/^\/daily\/weekly\/\d{4}-\d{2}-\d{2}\/?$/.test(path) && !hash) {
    return link('calendar', '周表')
  }
  if (path.startsWith('/linkualog/')) return link('words', params.get('review') === 'due' ? '复习' : '查词')
  if (/解析|答案/.test(title)) return link('solution', '题解')
  const label = title.match(/单选|多选|材料|例题|笔记|精读|复测|辨析|教材|王道/)?.[0]
  return link('book', label || '资料')
}

// The weekly planner writes a link-only paragraph, then a separate return
// link. Do not pull links out of prose, images, code blocks or nested lists.
function linkRow(node) {
  if (node?.type !== 'paragraph') return []
  const links = []
  for (const child of node.children) {
    if (child.type === 'text' && /^[\s·|•、]*$/.test(child.value)) continue
    const link = shortcut(child)
    if (!link) return []
    links.push(link)
  }
  return links
}

export function studyLinks(description, checklist = []) {
  if (!description?.includes('/daily/weekly/print/')) return null
  const [first, ...rest] = fromMarkdown(description).children
  const links = linkRow(first)
  if (!links.some(link => link.icon === 'paper')) return null

  let notes = description.slice(first.position.end.offset)
  for (const paragraph of rest) {
    const row = linkRow(paragraph)
    if (row.length !== 1 || row[0].icon !== 'calendar' || !row[0].title.includes('周计划')) continue
    links.push(row[0])
    notes = description.slice(first.position.end.offset, paragraph.position.start.offset) +
      description.slice(paragraph.position.end.offset)
    break
  }

  // Some worksheets put the answer link on the grading step only.
  if (!links.some(link => link.icon === 'answer')) {
    for (const { text } of checklist) {
      if (!text.includes('/daily/weekly/print/')) continue
      const answer = fromMarkdown(text).children.flatMap(node => node.children || [])
        .map(shortcut).find(link => link?.icon === 'answer')
      if (answer) {
        links.push(answer)
        break
      }
    }
  }
  const unique = [...new Map(links.map(link => [link.href, link])).values()]
  const order = { paper: 0, answer: 2, calendar: 3 }
  unique.sort((a, b) => (order[a.icon] ?? 1) - (order[b.icon] ?? 1))
  return { links: unique, notes: notes.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd() }
}
