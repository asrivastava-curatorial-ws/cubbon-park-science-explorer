import type { JSX } from 'preact';

/**
 * One small, consistent icon set, drawn for this app: 24-unit grid, round
 * joins, stroke follows the text colour. Add a name here and it is available
 * everywhere as <Icon name="..." />.
 */
const PATHS = {
  explore: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  map: <><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" /><path d="M9 4v14M15 6v14" /></>,
  journal: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M9 3.5v17M12 8.5h4M12 12h4" /></>,
  passport: <><circle cx="12" cy="10" r="6.5" /><path d="M8.5 15.5 7 21l5-2 5 2-1.5-5.5M9.5 10l1.8 1.8L14.7 8.2" /></>,
  more: <><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></>,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  chevron: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="M5 12.5 9.5 17 19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  camera: <><path d="M4 8.5h3L8.5 6h7L17 8.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" /></>,
  image: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="M4 17l4.5-4.5 3.5 3.5 3-3 5 5" /></>,
  locate: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" /></>,
  share: <><path d="M12 15V4M8 7.5l4-4 4 4" /><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12" /></>,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6" />,
  edit: <><path d="M4 20l1-4L16.5 4.5a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L8 19l-4 1Z" /><path d="M14.5 6.5l3 3" /></>,
  spot: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  wonder: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8" /><circle cx="12" cy="16.6" r="0.6" fill="currentColor" /></>,
  play: <><path d="M4 7h8M18 7h2M4 12h2M12 12h8M4 17h10M20 17h0" /><circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="12" r="2.2" /><circle cx="17" cy="17" r="2.2" /></>,
  try: <><path d="M9.5 3.5h5M10.5 3.5V9L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9V3.5" /><path d="M8 15h8" /></>,
  why: <><path d="M9.5 17.5h5M10.5 20.5h3" /><path d="M9.5 15c-2-1.2-3.5-3.2-3.5-5.6A6 6 0 0 1 12 3.5a6 6 0 0 1 6 5.900c0 2.400-1.500 4.400-3.500 5.600v2h-5v-2Z" /></>,
  connect: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100" /></>,
  check_list: <path d="M4 6.500 5.500 8 8 5.500M4 12.500 5.500 14 8 11.500M4 18.500 5.500 20 8 17.500M11.500 7H20M11.500 13H20M11.500 19H20" />,
  leaf: <path d="M5 19c0-8 5-13 14-14 0 9-4 14-12 14M5 19c3-5 6-8 10-10" />,
  alert: <><path d="M12 4 2.500 20h19L12 4Z" /><path d="M12 10v4.500" /><circle cx="12" cy="17.200" r="0.600" fill="currentColor" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.500" /><circle cx="12" cy="7.800" r="0.600" fill="currentColor" /></>,
  external: <path d="M14 4.500h5.500V10M19.500 4.500 11 13M17.500 14v4a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 18V8A1.500 1.500 0 0 1 6 6.500h4" />,
  walk: <><circle cx="6" cy="17" r="2" /><circle cx="18" cy="7" r="2" /><path d="M8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" /></>,
  research: <><path d="M9 4.500h6v3H9z" /><path d="M9 6H6.500A1.500 1.500 0 0 0 5 7.500v11A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500v-11A1.500 1.500 0 0 0 17.500 6H15M8.500 12h7M8.500 15.500h5" /></>,
  pin: <><path d="M12 21s6.500-5.800 6.500-11a6.500 6.500 0 0 0-13 0c0 5.200 6.500 11 6.500 11Z" /><circle cx="12" cy="10" r="2.300" /></>,
  undo: <path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  download: <path d="M12 4v11M8 11.500l4 4 4-4M5 19.500h14" />,
  refresh: <path d="M19 12a7 7 0 1 1-2.100-5M19 4.500V8h-3.500" />,
  lock: <><rect x="5.500" y="10.500" width="13" height="9.500" rx="2" /><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" /></>,
} satisfies Record<string, JSX.Element>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, class: cls }: { name: IconName; size?: number; class?: string }) {
  return (
    <svg
      class={cls ? `icon ${cls}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
