import UiIcon from './UiIcon';
import { localDate } from '../utils/weeklyPack';

const shortDate = date => date.slice(5).replace('-', '/');

export default function WeeklyPack({ pack, day, onDayChange, items, onReload }) {
  if (!pack) return <div role="status">正在读取词包…</div>;
  if (pack.error) return (
    <div className="week-pack-row" role="status">
      {pack.error}
      <button type="button" onClick={onReload}>重试</button>
    </div>
  );

  const days = [...new Set(pack.entries.map(item => item.day))];
  const today = localDate();
  const reviewed = items.filter(item => item.reviewed).length;
  const missing = items.filter(item => item.missing).length;
  const complete = items.length > 0 && reviewed === items.length;
  const isCurrent = pack.start <= today && today <= pack.end;
  const sheetUrl = new URL(pack.printUrl, window.location.origin);
  if (day) sheetUrl.searchParams.set('day', day.slice(-2));
  return (
    <section className="week-pack" aria-label="词包范围">
      <div className="week-pack-row">
        <strong>{shortDate(pack.start)} – {shortDate(pack.end)}</strong>
        <a href={pack.planUrl}><UiIcon name="notebook" size={14} />周计划</a>
        <a href={sheetUrl.href} target="_blank" rel="noopener"><UiIcon name="file" size={14} />练习卷</a>
        <button type="button" onClick={onReload} aria-label="刷新词包"><UiIcon name="refresh" size={14} /></button>
      </div>
      <div className="week-pack-days" role="group" aria-label="选择复习日期">
        <button type="button" aria-pressed={!day} onClick={() => onDayChange('')}>整周</button>
        {days.map(date => (
          <button key={date} type="button" aria-pressed={date === day}
            aria-label={date} title={date} aria-current={date === today ? 'date' : undefined}
            onClick={() => onDayChange(date)}>
            {date === today ? '今天' : '周' + '日一二三四五六'[new Date(date).getUTCDay()]}
          </button>
        ))}
      </div>
      {items.length > 0 && (
        <div className="week-pack-progress" role="status">
          <span>{complete ? '已完成' : isCurrent ? '本周已评分' : '当周已评分'} {reviewed} / {items.length}</span>
          <progress value={reviewed} max={items.length} aria-label="本周已评分" />
          {missing > 0 && <span>{missing} 词缺失</span>}
        </div>
      )}
    </section>
  );
}
