/** Schlichte Linien-Symbole (24er Raster), Farbe über currentColor */
const paths: Record<string, string> = {
  select: 'M5 3l13 7-6 1.5L9 18z',
  wall: 'M3 6h18M3 18h18M6 6v12M18 6v12',
  room: 'M4 4h16v16H4zM4 12h7v8',
  door: 'M5 21V3h10v18M15 21h4M5 21H3M12 12h.01M15 3l4 2v14',
  window: 'M4 4h16v16H4zM12 4v16M4 12h16',
  furniture: 'M4 12V8a2 2 0 012-2h12a2 2 0 012 2v4M3 12h18v5H3zM5 17v2M19 17v2',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3',
  plan: 'M3 3h18v18H3zM3 9h8M11 3v18M11 15h10',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  rotl: 'M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5',
  rotr: 'M21 12a9 9 0 11-9-9 9 9 0 016.4 2.6L21 8M21 3v5h-5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  house: 'M3 11l9-7 9 7M5 10v10h14V10',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  focus: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z',
  walls: 'M3 20h18M5 20v-6h4v6M10 20v-9h4v9M15 20v-4h4v4',
  measure: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2',
  share: 'M12 3v12M7 8l5-5 5 5M5 13v6h14v-6',
  switch: 'M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM10 7h4v10h-4zM10 12h4',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z',
  blind: 'M4 3h16M5 3v14h14V3M5 7h14M5 11h14M12 17v4M10 21h4',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  stop: 'M7 7h10v10H7z',
  tv: 'M3 5h18v12H3zM8 21h8M12 17v4',
  power: 'M12 3v8M7.5 6.5a7 7 0 109 0',
  socket: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9 10.5v3M15 10.5v3',
  panel: 'M3 6h18v12H3zM6 9h5v3H6zM13 9h5v3h-5zM6 14h12',
  hub: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
  heater: 'M4 6h16v11H4zM8 6v11M12 6v11M16 6v11M6 17v2M18 17v2',
  ac: 'M3 5h18v7H3zM6 9h12M8 15c-1 1.5 1 2.5 0 4M12 15c-1 1.5 1 2.5 0 4M16 15c-1 1.5 1 2.5 0 4',
  thermo: 'M10 13.5V5a2 2 0 014 0v8.5a4 4 0 11-4 0zM12 9v7',
  minus: 'M5 12h14',
  contact: 'M4 3h10v18H4zM9 3v18M4 12h10M17 8h3v8h-3z',
  smoke: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01',
  motion: 'M13 4a2 2 0 100 4 2 2 0 000-4zM8 21l3-6 3 3v3M11 15l1-5 4 3h3M12 10L8 11l-2 3',
  alert: 'M12 3L2 20h20zM12 10v4M12 17h.01',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3M9 21h6',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  scene: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
}

export function Icon({ name, size = 20 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="icon">
      <path d={paths[name] ?? ''} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
