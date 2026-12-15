export function boardTree(boards) {
  const root = { path: '', folders: new Map(), boards: [] }
  for (const board of boards) {
    let node = root
    for (const name of board.folder ? board.folder.split('/') : []) {
      if (!node.folders.has(name)) {
        const path = node.path ? node.path + '/' + name : name
        node.folders.set(name, { name, path, folders: new Map(), boards: [] })
      }
      node = node.folders.get(name)
    }
    node.boards.push(board)
  }
  function arrange(node) {
    node.folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    node.boards.sort((a, b) => (b.week_start || '').localeCompare(a.week_start || ''))
    node.folders.forEach(arrange)
  }
  arrange(root)
  return root
}

export function folderPaths(node) {
  return node.folders.flatMap(folder => [folder.path, ...folderPaths(folder)])
}

export function isCurrentWeek(board, today) {
  if (!board?.week_start) return false
  const days = (Date.parse(today) - Date.parse(board.week_start)) / 86400000
  return days >= 0 && days < 7
}

export function boardLabel(board) {
  const start = board?.week_start
  if (!start) return board?.title
  const folder = board.folder?.split('/')[0]
  if (board.title !== start && board.title !== folder + ' · ' + start) return board.title
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 6)
  const last = end.toISOString().slice(0, 10)
  return start.replaceAll('-', '.') + ' – ' + last.slice(start.slice(0, 4) === last.slice(0, 4) ? 5 : 0).replaceAll('-', '.')
}
