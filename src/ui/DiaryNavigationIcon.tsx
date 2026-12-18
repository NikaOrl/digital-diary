import Svg, { Path } from 'react-native-svg';

import type { Destination } from '../navigation/routes';
import { journalPalette } from './journalPalette';

const icons: Record<Destination, string> = {
  today:
    'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4m0-13.4-1.4 1.4M6.7 17.3l-1.4 1.4',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7.5 14h1m3 0h1m3 0h1m-9 3.5h1m3 0h1m3 0h1',
  tasks:
    'M7 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6a2 2 0 0 1 0 4H9a2 2 0 0 1 0-4Zm-2 12 3 3 7-7',
  habits:
    'M12 21v-8m0 4C6.5 17 4 14 4 9c5 0 8 3 8 8Zm0-3c0-6 3-9 8-9 0 5-3 9-8 9Z',
  trackers: 'M4 20h16M6 16v-3m6 3V9m6 7V5M5 8l4-3 3 1 4-4',
  dutch:
    'M12 6C9 4 6 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 1Zm0 0v14M6 9h3m-3 4h3m6-4h3',
  english:
    'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4v-4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3 4h10M7 13h7',
  content:
    'M4 10h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Zm0 0L3 6l15-3 1 4L4 10Zm3-4.8 2.6 3.6m2.8-4.7 2.6 3.5M9 15h6',
  health:
    'M12 20 4.7 13a4.7 4.7 0 0 1 6.7-6.6l.6.7.6-.7a4.7 4.7 0 0 1 6.7 6.6L12 20Z',
  rewards:
    'm12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z',
  sections:
    'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Zm4 4.5-2 6-6 2 2-6 6-2Z',
  account: 'M7 18a4 4 0 1 1 .6-8A5 5 0 0 1 17 9a4.5 4.5 0 0 1 .5 9H7Z',
};

export function DiaryNavigationIcon({
  destination,
  selected = false,
}: {
  destination: Destination;
  selected?: boolean;
}) {
  return (
    <Svg aria-hidden width={22} height={22} viewBox="0 0 24 24">
      <Path
        d={icons[destination]}
        fill="none"
        stroke={selected ? '#FFFFFF' : journalPalette.forest}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
