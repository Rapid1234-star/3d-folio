const paths = {
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  menu: 'M4 5h16M4 12h11M4 19h16M19 10l2 2-2 2',
  garage: 'M2 19V8l10-5 10 5v11M5 16l2-5h10l2 5v3H5zM6 19v2m12-2v2M7 16h1m8 0h1',
  trophy: 'M6 4h12l-1 7a5 5 0 0 1-10 0zM6 6H2q0 6 5 6m11-6h4q0 6-5 6M12 16v4m-4 1h8',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  muted: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  graphics: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  spark: 'M12 2Q13 11 21 12Q13 13 12 22Q11 13 3 12Q11 11 12 2Z',
  bolt: 'M14 2L4 14h7l-1 8 10-12h-7z',
  moon: 'M19 16A9 9 0 0 1 9 3a9 9 0 1 0 10 13ZM18 3v5m-2.5-2.5h5',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  rain: 'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7zM8 17l-1 3m6-3-1 4m6-4-1 3',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  route: 'M2 8h5l3-4h6l4 5h2v7h-2M4 16H2v-4m7 4h5M9 9h7M8 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm12 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={name === 'spark' || name === 'bolt' ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
