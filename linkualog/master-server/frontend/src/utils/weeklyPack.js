export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function weekEnd(start) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return '';
  const date = new Date(start);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== start) return '';
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

function sitePath(value) {
  return typeof value === 'string' && /^\/(?!\/)/.test(value) && !value.includes('\\');
}

// The board owns the two URLs. This also supports study weeks that start midweek.
export function findPlan(boards, requestedStart, today) {
  const board = boards.filter(({ week_start: start, plan_url, print_url }) => (
    weekEnd(start) && sitePath(plan_url) && sitePath(print_url)
    && (requestedStart ? start === requestedStart : start <= today && today <= weekEnd(start))
  )).sort((a, b) => b.week_start.localeCompare(a.week_start))[0];
  if (!board) return null;
  return { start: board.week_start, end: weekEnd(board.week_start), planUrl: board.plan_url, printUrl: board.print_url };
}

export function readWordSheet(sheet, plan) {
  return Object.keys(sheet).sort().flatMap(day => {
    if (day < plan.start || day > plan.end || !weekEnd(day) || !Array.isArray(sheet[day])) return [];
    return sheet[day].map(({ href, sentence, meaning, phrase }, index) => {
      const params = new URLSearchParams(href.split('?')[1]);
      const category = params.get('cat');
      const word = params.get('word');
      if (!word || !category) throw new Error('卷面词条缺少词本或词头');
      return { day, category, word, number: index + 1, sentence, meaning, phrase };
    });
  });
}

export function packEntries(rows, items) {
  if (items.length !== rows.length) throw new Error('词条数量与卷面不符');
  return rows.map((row, index) => {
    const item = items[index];
    if (!item) return { ...row, id: `${row.category}/${row.word}.json`, missing: true };
    return { ...row, ...item, id: `${item.category}/${item.file}` };
  });
}

export function entriesForDay(entries, day) {
  const seen = new Set();
  return entries.filter(item => {
    if ((day && item.day !== day) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function nextPackEntry(items, currentId, afterScore) {
  const index = items.findIndex(item => item.id === currentId);
  const ordered = [...items.slice(index + 1), ...items.slice(0, Math.max(index, 0))];
  return ordered.find(item => !item.missing && (!afterScore || !item.reviewed));
}
