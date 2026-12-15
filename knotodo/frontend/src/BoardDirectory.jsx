import { useId, useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { boardLabel, folderPaths, isCurrentWeek } from './utils/boardTree'

export function FolderField({ tree, value, onChange }) {
  const id = useId()
  const paths = folderPaths(tree)
  return (
    <div className="knt-form-row">
      <label htmlFor={id}>所在目录</label>
      <input id={id} list={id + '-paths'} value={value || ''} autoComplete="off"
        placeholder="用 / 分隔，留空为根目录"
        onChange={event => onChange(event.target.value)} />
      <datalist id={id + '-paths'}>
        {paths.map(path => <option value={path} key={path} />)}
      </datalist>
    </div>
  )
}

function Branch({ node, active, today, onPick, onAdd }) {
  return (
    <>
      {node.folders.map(folder => (
        <details key={folder.path} open className="knt-folder">
          <summary>
            <Icon name="right" size={14} />
            <Icon name="folder" size={17} />
            <strong title={folder.path}>{folder.name}</strong>
            <button type="button" className="knt-quiet" title="在此目录新建看板"
              aria-label={'在' + folder.path + '下新建看板'}
              onClick={event => { event.preventDefault(); onAdd(folder.path) }}>
              <Icon name="plus" />
            </button>
          </summary>
          <div className="knt-folder-children">
            <Branch node={folder} active={active} today={today} onPick={onPick} onAdd={onAdd} />
          </div>
        </details>
      ))}
      {node.boards.map(board => (
        <button key={board.id} type="button" className="knt-board-item"
          aria-current={active?.id === board.id ? 'true' : undefined}
          title={board.title} onClick={() => onPick(board)}>
          <Icon name={board.week_start ? 'calendar' : 'boards'} />
          <strong>{boardLabel(board)}</strong>
          {isCurrentWeek(board, today) && <small>本周</small>}
          <span>{board.card_count}</span>
        </button>
      ))}
    </>
  )
}

function CreateBoard({ tree, folder, setFolder, onCreate, disabled }) {
  const [title, setTitle] = useState('')
  const submit = async event => {
    event.preventDefault()
    if (disabled || !title.trim()) return
    if (await onCreate(title.trim(), folder)) setFolder(null)
  }
  return (
    <form className="knt-board-create" inert={disabled} onSubmit={submit} onKeyDown={event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setFolder(null)
      }
    }}>
      <div className="knt-form-row">
        <label htmlFor="new-board-title">看板名称</label>
        <input id="new-board-title" autoFocus required maxLength={120}
          value={title} onChange={event => setTitle(event.target.value)} placeholder="新看板名称" />
      </div>
      <FolderField tree={tree} value={folder} onChange={setFolder} />
      <div className="knt-inline-actions">
        <button type="button" className="knt-quiet" onClick={() => setFolder(null)}>取消</button>
        <button className="knt-btn knt-btn--primary" disabled={disabled || !title.trim()}>创建</button>
      </div>
    </form>
  )
}

export function BoardDirectory({
  tree, active, today, onPick, onCreate, disabled, folder, setFolder, visible, onClose,
}) {
  const list = useRef(null)
  useLayoutEffect(() => {
    if (!visible) return
    const row = list.current.querySelector('[aria-current]')
    for (let parent = row?.closest('details'); parent; parent = parent.parentElement.closest('details')) {
      parent.open = true
    }
    row?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active?.id, active?.folder, visible])

  const add = path => {
    setFolder(path)
    document.getElementById('new-board-title')?.focus()
  }
  const pick = board => {
    setFolder(null)
    onPick(board)
  }
  return (
    <aside className="knt-boards" id="directory" aria-label="看板目录" tabIndex={-1} inert={!visible}>
      <header>
        <h2>看板目录</h2>
        <button type="button" className="knt-quiet" aria-label="新建看板" title="新建看板"
          disabled={disabled} onClick={() => add('')}>
          <Icon name="plus" size={18} />
        </button>
        <button type="button" className="knt-modal-close knt-directory-close" aria-label="关闭看板目录"
          onClick={onClose}>×</button>
      </header>
      {folder !== null && (
        <CreateBoard tree={tree} folder={folder} setFolder={setFolder} onCreate={onCreate} disabled={disabled} />
      )}
      <nav className="knt-board-list" ref={list} aria-label="切换看板" inert={disabled}>
        <Branch node={tree} active={active} today={today} onPick={pick} onAdd={add} />
      </nav>
    </aside>
  )
}

export function BoardResources({ board, today }) {
  if (!board?.plan_url && !board?.print_url) return null
  const week = isCurrentWeek(board, today) ? '本周' : board.week_start ? '该周' : ''
  return (
    <nav className="knt-board-resources" aria-label="看板资料">
      {board.plan_url && (
        <a href={board.plan_url} target="_blank" rel="noopener noreferrer"
          title={'查看' + week + '计划'} aria-label={'查看' + week + '计划'}>
          <Icon name="calendar" size={17} />{week}计划
        </a>
      )}
      {board.print_url && (
        <a href={board.print_url} target="_blank" rel="noopener noreferrer"
          title={'查看' + week + '打印材料'} aria-label={'查看' + week + '打印材料'}>
          <Icon name="print" size={17} />打印材料
        </a>
      )}
    </nav>
  )
}
