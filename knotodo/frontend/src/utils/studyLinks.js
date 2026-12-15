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
    // Older review cards link to the plan, where the review used to live.
    if (title === '周复盘') {
      return { ...link('book', '总结'), href: path.replace('/weekly/', '/summaries/') }
    }
    return link('calendar', '计划')
  }
  if (path.startsWith('/daily/summaries/')) return link('book', '总结')
  if (path.startsWith('/linkualog/')) return link('words', params.get('review') === 'due' ? '复习' : '查词')
  if (/解析|答案/.test(title)) return link('solution', '题解')
  const label = title.match(/单选|多选|材料|例题|笔记|精读|复测|辨析|教材|王道/)?.[0]
  return link('book', label || '资料')
}

// Only the first, link-only paragraph supplies shortcuts. Leave prose,
// images, code blocks and nested lists in the user's notes.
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

// Older syncs appended a standalone return link. Only remove the generated
// paragraph for this plan, never a link inside a note, list or code block.
export function withoutPlanReturn(description, planUrl) {
  if (!planUrl || !description?.includes('[返回周计划]')) return description
  const paragraph = fromMarkdown(description).children.find(node => {
    if (node.type !== 'paragraph' || node.children.length !== 1) return false
    const link = shortcut(node.children[0])
    return link?.title === '返回周计划' && link.icon === 'calendar' &&
      link.href.split('?')[0] === planUrl && /\?day=\d{4}-\d{2}-\d{2}$/.test(link.href)
  })
  if (!paragraph) return description
  const before = description.slice(0, paragraph.position.start.offset)
  const after = description.slice(paragraph.position.end.offset).replace(/^(?:[ \t]*\r?\n)+/, '')
  return after ? before + after : before.trimEnd()
}

export function studyLinks(description, checklist = [], planUrl) {
  if (!description?.includes('/daily/weekly/print/')) return null
  const [first] = fromMarkdown(description).children
  const row = linkRow(first)
  const paper = row.find(link => link.icon === 'paper')
  if (!paper) return null
  const week = paper.href.match(/^\/daily\/weekly\/print\/(\d{4}-\d{2}-\d{2})\//)?.[1]
  const plan = planUrl ?? (week && `/daily/weekly/${week}/`)
  const links = row.filter(link => link.icon !== 'calendar' || link.href.split('?')[0] !== plan)
  const notes = withoutPlanReturn(description.slice(first.position.end.offset), plan)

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
