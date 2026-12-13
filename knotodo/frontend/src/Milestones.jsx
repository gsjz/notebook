import { useEffect, useRef, useState } from 'react'
import { deleteMilestone, getMilestones, saveMilestone } from './api/client'
import Icon from './Icon'
import './milestones.css'

const countdown = days => days === 0 ? '今天' : days > 0 ? `还有 ${days} 天` : `已过 ${-days} 天`
const monthDay = date => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`
const fullDate = date => `${date.slice(0, 4)}年${monthDay(date)}`

export function MonthMilestones({ items, selectedDay, onPick }) {
  if (!items.length) return null
  return (
    <div className="knt-month-milestones" aria-label="当月里程碑">
      {items.map(item => (
        <button key={item.id} type="button" aria-pressed={selectedDay === item.date}
          onClick={() => onPick(item.date)} title={item.title}>
          <Icon name="flag" size={13} />
          <time dateTime={item.date}>{Number(item.date.slice(8))}日</time>
          <span>{item.title}</span>
          {item.estimated && <small>预计</small>}
          <strong>{countdown(item.days)}</strong>
        </button>
      ))}
    </div>
  )
}

export default function Milestones({ items, onChange, today, onJump }) {
  const dialog = useRef(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const upcoming = items.filter(item => item.days >= 0)
  const past = items.filter(item => item.days < 0).reverse()
  const nearest = upcoming[0] || past[0]

  useEffect(() => {
    if (!loading) return
    let active = true
    getMilestones()
      .then(result => { if (active) onChange(result.items) })
      .catch(err => { if (active) setLoadError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loading, onChange])

  const edit = item => {
    setError('')
    setDraft(item)
  }

  const save = async (remove = false) => {
    if (saving) return
    const { id, title, date, estimated } = draft
    if (remove && !window.confirm(`删除里程碑“${title}”？`)) return
    setSaving(true)
    setError('')
    try {
      if (remove) {
        await deleteMilestone(id)
        onChange(current => current.filter(item => item.id !== id))
      } else {
        const { item } = await saveMilestone(id, { title: title.trim(), date, estimated })
        onChange(current => [...current.filter(entry => entry.id !== id), item]
          .sort((a, b) => a.date.localeCompare(b.date)))
      }
      edit(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const renderGroup = (heading, group) => group.length > 0 && (
    <section className="knt-milestone-group">
      <h3>{heading}</h3>
      {group.map(item => (
        <div key={item.id} className={`knt-milestone-row${item.days < 0 ? ' is-past' : ''}`}>
          <button className="knt-milestone-jump" type="button" title="在日历中查看"
            onClick={() => { dialog.current.close(); onJump(item.date) }}>
            <time dateTime={item.date}>
              <small>{item.date.slice(0, 4)}年</small>
              <strong>{monthDay(item.date)}</strong>
            </time>
            <span className="knt-milestone-name">{item.title}
              {item.estimated && <small className="knt-estimate">预计</small>}
            </span>
            <strong className="knt-milestone-days">{countdown(item.days)}</strong>
          </button>
          <button type="button" className="knt-quiet" aria-label={`编辑${item.title}，${fullDate(item.date)}`}
            title="编辑里程碑" onClick={() => edit(item)}><Icon name="edit" /></button>
        </div>
      ))}
    </section>
  )

  return (
    <>
      <button type="button" className="knt-quiet knt-milestone-trigger" aria-haspopup="dialog"
        onClick={() => { edit(null); dialog.current.showModal() }}>
        <Icon name="flag" size={18} />里程碑
        {nearest && <>
          <span className="knt-milestone-next">{monthDay(nearest.date)} · {nearest.title}</span>
          <strong>{nearest.estimated ? '预计' : ''}{countdown(nearest.days)}</strong>
        </>}
      </button>
      <dialog ref={dialog} className="knt-milestones" aria-labelledby="milestones-title"
        onKeyDown={event => event.stopPropagation()}
        onCancel={event => { if (saving) event.preventDefault() }}
        onClick={event => { if (event.target === dialog.current && !saving) dialog.current.close() }}>
        <div className="knt-milestone-inner">
          <header className="knt-detail-modal-head">
            <Icon name="flag" size={19} />
            <h2 id="milestones-title">{draft ? (draft.id ? '编辑里程碑' : '新增里程碑') : '里程碑'}</h2>
            {!draft && !loading && !loadError && (
              <button className="knt-btn knt-btn--tiny" type="button"
                onClick={() => edit({ title: '', date: today, estimated: false })}>
                <Icon name="plus" size={14} />新增里程碑
              </button>
            )}
            <button className="knt-modal-close" type="button" aria-label="关闭里程碑"
              disabled={saving} onClick={() => dialog.current.close()}>×</button>
          </header>
          {draft ? (
            <form className="knt-editor" onSubmit={event => { event.preventDefault(); void save() }}>
              <div className="knt-form-row">
                <label htmlFor="milestone-title">名称</label>
                <input id="milestone-title" required maxLength={80} autoFocus placeholder="例如，第一轮复习完成"
                  value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
              </div>
              <div className="knt-form-row">
                <label htmlFor="milestone-date">日期</label>
                <input id="milestone-date" type="date" required max="9999-12-31" value={draft.date}
                  onChange={event => setDraft({ ...draft, date: event.target.value })} />
              </div>
              <label className="knt-archive">
                <input type="checkbox" checked={draft.estimated}
                  onChange={event => setDraft({ ...draft, estimated: event.target.checked })} />
                标记为预计日期
              </label>
              {error && <p role="alert" className="is-danger">{error}</p>}
              <div className="knt-milestone-actions">
                {draft.id && <button type="button" className="knt-quiet is-danger"
                  onClick={() => void save(true)} disabled={saving}>删除里程碑</button>}
                <button type="button" className="knt-btn" onClick={() => edit(null)} disabled={saving}>取消</button>
                <button type="submit" className="knt-btn knt-btn--primary"
                  disabled={saving || !draft.title.trim() || !draft.date}>保存</button>
              </div>
            </form>
          ) : (
            <div className="knt-milestone-list">
              {loading ? <p>正在加载…</p> : loadError ? (
                <p role="alert">{loadError} <button className="knt-btn"
                  onClick={() => { setLoadError(''); setLoading(true) }}>重试</button></p>
              ) : !items.length ? <p>还没有里程碑。添加一个日期，记录离目标还有多少天。</p> : <>
                {renderGroup('今天与未来', upcoming)}
                {renderGroup('已过去', past)}
                <p className="knt-hint">点击里程碑可跳到对应月份。所有看板共用这些日期。</p>
                {items.some(item => item.estimated) && (
                  <p className="knt-hint">预计日期仅供规划，考研按初试首日倒计时。考试安排请核对
                    <a href="https://cet.neea.edu.cn/" target="_blank" rel="noreferrer">中国教育考试网</a>和
                    <a href="https://yz.chsi.com.cn/kyzx/jybzc/" target="_blank" rel="noreferrer">研招网</a>。
                  </p>
                )}
              </>}
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}
