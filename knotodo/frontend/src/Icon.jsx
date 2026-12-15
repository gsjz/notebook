const paths = {
  panelLeft: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16',
  panelRight: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM15 4v16',
  print: 'M6 9V3h12v6M6 17H3v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6h-3M6 14h12v7H6zM17 12h1',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  search: 'M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  boards: 'M3 4h18v16H3zM9 4v16m6-16v16M3 10h6m0 4h6m0-5h6',
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  archive: 'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
  plus: 'M5 12h14M12 5v14',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  edit: 'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  done: 'M5 12l4 4 10-10',
  keyboard: 'M2 5h20v14H2zM5 9h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2M5 12h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2M8 15h8',
  inbox: 'M2 13l4-9h12l4 9v7H2zM2 13h6l2 3h4l2-3h6',
  paper: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  answer: 'M19 17H6a2 2 0 0 0 0 4h13V3H6a2 2 0 0 0-2 2v14M8 10l2.5 2.5L15 8',
  solution: 'M6 3h12a2 2 0 0 1 2 2v16l-4-3H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 10l3 3 5-5',
  words: 'M3 5h11v15H3zM6 9h5m-5 4h3m8-9 4 1-2 15-3-.5',
}

export default function Icon({ name, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
