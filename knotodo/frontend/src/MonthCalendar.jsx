import { useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { MonthMilestones } from './Milestones'
import './month-calendar.css'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const monthFormatter = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' })

function calendarDays(cells, { milestones, recurringId, selectedDay, today }) {
  return cells.map(({ iso, date, inMonth, events }) => {
    const flags = milestones.filter(item => item.date === iso)
    const deadlines = events.filter(item => item.deadline).length
    const recurring = events.some(item => item.id === recurringId)
    const titles = flags.map(item => `${item.estimated ? '预计 · ' : ''}${item.title}`)
    const summary = [`${events.length} 项日程`, ...titles].join('，')
    const previews = [
      ...titles.map(text => ({ text, kind: 'milestone' })),
      ...events.map(item => ({
        text: `${item.deadline ? '截止 ' : ''}${item.time} ${item.title}`,
        kind: item.deadline ? 'deadline' : 'event',
      })),
    ]
    const marks = (
      <span className="knt-calendar-cell-marks">
        {flags.length > 0 && <span className="knt-milestone-mark" />}
        {events.length > 0 && <span className="knt-calendar-event-mark" title={summary} />}
        {recurring && <span className="knt-calendar-recurring-mark" title="选中的重复日程包含这一天" />}
        {deadlines > 0 && <span className="knt-calendar-deadline-mark" title={`截止 ${deadlines}`} />}
      </span>
    )
    const props = {
      type: 'button',
      className: `knt-calendar-cell${inMonth ? '' : ' is-outside'}${iso === selectedDay ? ' is-selected' : ''}${recurring ? ' is-recurring-focus' : ''}`,
      'aria-label': `${iso}，${summary}`,
      'aria-pressed': iso === selectedDay,
      'aria-current': iso === today ? 'date' : undefined,
      title: previews.map(item => item.text).join('\n') || undefined,
    }
    return { iso, date, props, marks, previews }
  })
}

const weekHeader = (
  <div className="knt-calendar-grid knt-calendar-grid--weekday">
    {weekdays.map(day => <span key={day}>{day}</span>)}
  </div>
)

function CalendarControls({ yearly = false, onShift, onToday }) {
  const step = yearly ? 12 : 1
  return (
    <div className="knt-inline-actions">
      <button type="button" className="knt-quiet" aria-label={yearly ? '上一年' : '上个月'} onClick={() => onShift(-step)}>
        <Icon name="left" />
      </button>
      <button type="button" className="knt-quiet" onClick={onToday}>今天</button>
      <button type="button" className="knt-quiet" aria-label={yearly ? '下一年' : '下个月'} onClick={() => onShift(step)}>
        <Icon name="right" />
      </button>
    </div>
  )
}

function YearGrid({ year, getMonthCells, calendar, onMonth, onPick }) {
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    const start = new Date(`${key}-01T12:00:00`).getDay() || 7
    return { key, start, cells: getMonthCells(key, true) }
  }), [year, getMonthCells])

  return (
    <div className="knt-year-grid">
      {months.map(({ key, start, cells }, index) => {
        const flags = calendar.milestones.filter(item => item.date.startsWith(key))
        const days = calendarDays(cells, { ...calendar, milestones: flags })
        const label = `${index + 1}月`
        return (
          <section key={key} className="knt-year-month">
            <button type="button" className="knt-year-month-title" aria-label={`查看${year}年${label}`}
              onClick={() => onMonth(index + 1)}>
              {label}<Icon name="right" size={13} />
              {flags.length > 0 && (
                <span title={flags.map(item => item.title).join('\n')}><Icon name="flag" size={12} />{flags.length}</span>
              )}
            </button>
            {weekHeader}
            <div className="knt-calendar-grid">
              {days.map(day => (
                <button key={day.iso} {...day.props} style={day.date === 1 ? { gridColumnStart: start } : undefined}
                  onClick={() => onPick(day.iso)}>
                  <strong>{day.date}</strong>{day.marks}
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export default function MonthCalendar({
  month, getMonthCells, today, selectedDay, milestones, recurringId, onShift, onToday, onPick, onCloseSchedule,
}) {
  const dialog = useRef(null)
  const monthButton = useRef(null)
  const [yearly, setYearly] = useState(false)
  const year = month.slice(0, 4)
  const label = monthFormatter.format(new Date(`${month}-01T12:00:00`))
  const monthMilestones = milestones.filter(item => item.date.startsWith(month))
  const cells = useMemo(() => getMonthCells(month), [getMonthCells, month])
  const calendar = { today, selectedDay, milestones, recurringId }
  const days = calendarDays(cells, calendar)

  const showMonth = number => {
    onShift(number - Number(month.slice(5)))
    setYearly(false)
    monthButton.current.focus()
  }

  const jumpToday = () => {
    onToday()
    if (yearly) {
      requestAnimationFrame(() => {
        dialog.current?.querySelector('[aria-current="date"]')?.scrollIntoView({ block: 'center' })
      })
    }
  }

  const pick = day => {
    dialog.current.close()
    onPick(day)
  }

  return (
    <section className="knt-panel">
      <header className="knt-panel-head">
        <h2>
          <button type="button" className="knt-expand-calendar" title="展开大日历"
            aria-label={`展开大日历，${label}`} aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
            <Icon name="calendar" />{label}<Icon name="expand" size={14} />
          </button>
        </h2>
        <div className="knt-inline-actions">
          <CalendarControls onShift={onShift} onToday={onToday} />
          <button type="button" className="knt-modal-close knt-schedule-close" aria-label="关闭日程面板" onClick={onCloseSchedule}>×</button>
        </div>
      </header>
      {weekHeader}
      <div className="knt-calendar-grid">
        {days.map(day => (
          <button key={day.iso} {...day.props} onClick={() => onPick(day.iso)}>
            <strong>{day.date}</strong>{day.marks}
          </button>
        ))}
      </div>
      <MonthMilestones items={monthMilestones} onPick={onPick} selectedDay={selectedDay} />

      <dialog className="knt-large-calendar" ref={dialog} aria-labelledby="large-calendar-title"
        onClose={() => setYearly(false)}
        onKeyDown={event => event.stopPropagation()}
        onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
        <div className="knt-month-sheet">
          <header>
            <h2 id="large-calendar-title" aria-live="polite"><Icon name="calendar" size={21} />{yearly ? `${year}年` : label}</h2>
            <div className="knt-calendar-mode" role="group" aria-label="日历视图">
              <button type="button" ref={monthButton} aria-label="月视图" aria-pressed={!yearly} onClick={() => setYearly(false)}>月</button>
              <button type="button" aria-label="年视图" aria-pressed={yearly} onClick={() => setYearly(true)}>年</button>
            </div>
            <CalendarControls yearly={yearly} onShift={onShift} onToday={jumpToday} />
            <button type="button" className="knt-modal-close" aria-label="关闭大日历"
              onClick={() => dialog.current.close()}>×</button>
          </header>
          {yearly ? (
            <YearGrid year={year} getMonthCells={getMonthCells} calendar={calendar} onMonth={showMonth} onPick={pick} />
          ) : (
            <>
              {weekHeader}
              <div className="knt-month-days">
                {days.map(day => (
                  <button key={day.iso} {...day.props} onClick={() => pick(day.iso)}>
                    <span className="knt-month-number">
                      <strong>{day.date}</strong>
                      {day.iso === today && <small>今天</small>}
                      {day.previews.length > 2 && <small>+{day.previews.length - 2}</small>}
                    </span>
                    {day.marks}
                    {day.previews.slice(0, 2).map(({ kind, text }, index) => (
                      <span key={index} className={`knt-month-entry is-${kind}`}>{text}</span>
                    ))}
                  </button>
                ))}
              </div>
              <MonthMilestones items={monthMilestones} onPick={pick} selectedDay={selectedDay} />
            </>
          )}
          <footer>
            <span><i className="knt-calendar-event-mark" />日程</span>
            <span><i className="knt-calendar-deadline-mark" />截止</span>
            <span><i className="knt-milestone-mark" />里程碑</span>
            <span>{yearly ? '点月份展开月历，点日期查看当天日程' : '选择日期查看当天时间轴'}</span>
          </footer>
        </div>
      </dialog>
    </section>
  )
}
