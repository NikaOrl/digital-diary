import type { Publication } from '../../diary';
import { MonthGrid } from '../ui/MonthGrid';

export function PublicationCalendar({
  selected,
  publications,
  select,
}: {
  selected: string;
  publications: Publication[];
  select: (date: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const publication of publications)
    counts.set(publication.date, (counts.get(publication.date) ?? 0) + 1);

  return (
    <MonthGrid
      title="Календарь публикаций"
      selected={selected}
      move={select}
      select={select}
      marks={
        new Map([...counts].map(([date, count]) => [date, `записей ${count}`]))
      }
    />
  );
}
