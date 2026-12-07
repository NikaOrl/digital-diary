import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import type { Day, Diary } from '../../diary';
import { Button, Card } from '../ui/components';
import { MonthGrid } from '../ui/MonthGrid';
import { styles } from '../ui/styles';

export function DailyReflection({
  day,
  today,
  data,
  update,
}: {
  day: Day;
  today: string;
  data: Diary;
  update: (changes: Day) => void;
}) {
  const [calendar, setCalendar] = useState<string>();
  return (
    <>
      <Card title="Итог дня">
        <TextInput
          accessibilityLabel="Одно слово про день"
          placeholder="Одно слово про день"
          style={styles.input}
          value={day.word ?? ''}
          onChangeText={(word) => update({ word })}
        />
        {[0, 1, 2].map((index) => (
          <TextInput
            key={index}
            accessibilityLabel={`Что получилось ${index + 1}`}
            placeholder={`Что получилось ${index + 1}`}
            style={styles.input}
            value={day.wins?.[index] ?? ''}
            onChangeText={(value) =>
              update({
                wins: Array.from({ length: 3 }, (_, slot) =>
                  slot === index ? value : (day.wins?.[slot] ?? ''),
                ),
              })
            }
          />
        ))}
        <TextInput
          multiline
          style={[styles.input, styles.multiline]}
          accessibilityLabel="Итог дня"
          placeholder="Что перенести на завтра?"
          value={day.reflection ?? ''}
          onChangeText={(reflection) => update({ reflection })}
        />
        <Button
          label={day.closed ? 'День закрыт · +5' : 'Закрыть день · +5'}
          active
          disabled={day.closed}
          onPress={() => update({ closed: true })}
        />
        {day.closed && (
          <Text style={styles.muted} accessibilityLiveRegion="polite">
            ✦ День закрыт
          </Text>
        )}
        <Button
          label={
            calendar
              ? 'Скрыть календарь закрытых дней'
              : 'Календарь закрытых дней'
          }
          onPress={() => setCalendar(calendar ? undefined : today)}
        />
      </Card>
      {calendar && (
        <MonthGrid
          title="Закрытые дни"
          selected={calendar}
          marks={
            new Map(
              Object.entries(data.days)
                .filter(([, entry]) => entry.closed)
                .map(([date]) => [date, 'День закрыт']),
            )
          }
          move={setCalendar}
          select={setCalendar}
        />
      )}
    </>
  );
}
