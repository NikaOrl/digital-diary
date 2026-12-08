import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import type { BingoCell, Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

const empty = Array.from({ length: 16 }, (): BingoCell => ({
  title: '',
  done: false,
}));

export function MonthlyBingo({
  today,
  data,
  setData,
}: {
  today: string;
  data: Diary;
  setData: UpdateDiary;
}) {
  const month = today.slice(0, 7);
  const cells = data.monthlyBingo?.[month] ?? empty;
  const [active, setActive] = useState<number>();
  const selected = active === undefined ? undefined : cells[active];

  function update(index: number, changes: Partial<BingoCell>) {
    setData((current) => ({
      ...current,
      monthlyBingo: {
        ...current.monthlyBingo,
        [month]: (current.monthlyBingo?.[month] ?? empty).map((cell, slot) =>
          slot === index ? { ...cell, ...changes } : cell,
        ),
      },
    }));
  }

  return (
    <Card title="Бинго месяца">
      <Text style={styles.muted}>
        Отмечено {cells.filter((cell) => cell.done).length} из 16
      </Text>
      <View style={styles.calendarGrid}>
        {cells.map((cell, index) => (
          <TouchPressable
            dense
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`Клетка бинго ${index + 1}${cell.title ? ` — ${cell.title}` : ''}`}
            accessibilityState={{ selected: active === index }}
            onPress={() => setActive(index)}
            style={[
              styles.bingoCell,
              cell.done && styles.calendarMarked,
              active === index && styles.checkedCell,
            ]}
          >
            <Text numberOfLines={2} style={styles.muted}>
              {cell.title || String(index + 1)}
            </Text>
          </TouchPressable>
        ))}
      </View>
      {active !== undefined && selected && (
        <>
          <TextInput
            accessibilityLabel="Название клетки бинго"
            placeholder="Маленькое дело"
            style={styles.input}
            maxLength={80}
            value={selected.title}
            onChangeText={(title) =>
              update(active, {
                title,
                ...(!title.trim() ? { done: false } : {}),
              })
            }
          />
          <Button
            label={selected.done ? 'Снять отметку бинго' : 'Отметить клетку'}
            disabled={!selected.title.trim()}
            onPress={() => update(active, { done: !selected.done })}
          />
        </>
      )}
    </Card>
  );
}
