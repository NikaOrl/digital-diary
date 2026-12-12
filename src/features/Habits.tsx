import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Diary,
  type HabitIcon,
  habitsOn,
  id,
  saveItem,
  streak,
  toggleHabitDate,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { HabitBadge, habitIconLabel } from '../ui/HabitBadge';
import { HabitRow } from '../ui/HabitRow';
import { MonthGrid } from '../ui/MonthGrid';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { HabitIconPicker } from './HabitIconPicker';

export function Habits({
  today,
  data,
  setData,
}: {
  today: string;
  data: Diary;
  setData: UpdateDiary;
}) {
  const [mode, setMode] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<HabitIcon>('sprout');
  const [editing, setEditing] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState(today);
  const active = habitsOn(data, today);
  const completed = active.filter((item) => item.dates.includes(today)).length;
  const marked = new Set(data.habits.flatMap((item) => item.dates));
  const shining = new Set(
    [...marked].filter((day) => {
      const habits = habitsOn(data, day);
      return (
        habits.length > 0 && habits.every((item) => item.dates.includes(day))
      );
    }),
  );
  function reset() {
    setEditing(undefined);
    setName('');
    setIcon('sprout');
    setPicker(false);
  }
  function save() {
    const title = name.trim();
    if (!title) return;
    const key = editing ?? id();
    setData((current) => {
      const previous = current.habits.find((item) => item.id === key);
      return {
        ...current,
        habits: saveItem(current.habits, {
          ...(previous ?? { id: key, createdOn: today, dates: [] }),
          title,
          icon,
        }),
      };
    });
    reset();
  }
  const form = (edit: boolean) => (
    <View
      style={
        edit ? [styles.task, { backgroundColor: '#F5ECF7' }] : styles.group
      }
    >
      <TextInput
        accessibilityLabel="Название привычки"
        placeholder="Название привычки"
        style={styles.input}
        value={name}
        onChangeText={setName}
      />
      <View style={styles.row}>
        <HabitBadge icon={icon} />
        <Button
          label={habitIconLabel(icon)}
          accessibilityLabel={`Выбрать иконку: ${habitIconLabel(icon)}`}
          onPress={() => setPicker(true)}
        />
        {edit && <Button label="Отмена" onPress={reset} />}
        <Button
          label={edit ? 'Сохранить' : 'Добавить'}
          active
          disabled={!name.trim()}
          onPress={save}
        />
      </View>
    </View>
  );
  return (
    <>
      <SectionColumns
        primary={
          <>
            <Card
              title={mode ? 'Редактирование' : 'Привычки сегодня'}
              accessory={
                <Button
                  label={mode ? '✓ Готово' : '✎ Редактировать'}
                  style={styles.compactButton}
                  active={mode}
                  onPress={() => {
                    reset();
                    setDeleting(undefined);
                    setMode(!mode);
                  }}
                />
              }
            >
              <Text style={styles.muted}>
                {completed} из {active.length} отмечено сегодня
              </Text>
              {mode && (
                <Text style={styles.muted}>
                  Меняй название и иконку. Отметки сохранятся.
                </Text>
              )}
              {!active.length && (
                <Text style={styles.muted}>
                  Добавь первую привычку, чтобы отмечать её в календаре.
                </Text>
              )}
              {active.map((item) => (
                <View key={item.id} style={mode ? styles.task : styles.group}>
                  <HabitRow
                    habit={item}
                    detail={`Серия · ${streak(item.dates, today, data.restDays)} дн.`}
                    actions={
                      mode ? (
                        <>
                          <Button
                            label="✎"
                            accessibilityLabel={`Редактировать ${item.title}`}
                            onPress={() => {
                              setEditing(item.id);
                              setName(item.title);
                              setIcon(item.icon ?? 'sprout');
                            }}
                          />
                          <Button
                            label="×"
                            accessibilityLabel={`Удалить ${item.title}`}
                            onPress={() => setDeleting(item.id)}
                          />
                        </>
                      ) : (
                        <Checkbox
                          label={`Отметить сегодня — ${item.title}`}
                          checked={item.dates.includes(today)}
                          onToggle={() =>
                            setData((current) =>
                              toggleHabitDate(current, item.id, today),
                            )
                          }
                        />
                      )
                    }
                  />
                  {editing === item.id && form(true)}
                  {deleting === item.id && (
                    <View style={styles.task}>
                      <Text style={styles.heading}>
                        Удалить «{item.title}»?
                      </Text>
                      <Text style={styles.muted}>
                        Прошлые отметки останутся в истории.
                      </Text>
                      <View style={styles.row}>
                        <Button
                          label="Отмена"
                          onPress={() => setDeleting(undefined)}
                        />
                        <Button
                          label="Удалить"
                          style={{ backgroundColor: '#F1DFDA' }}
                          onPress={() => {
                            setData((current) => ({
                              ...current,
                              habits: current.habits.map((h) =>
                                h.id === item.id
                                  ? { ...h, archivedOn: today }
                                  : h,
                              ),
                            }));
                            setDeleting(undefined);
                            if (editing === item.id) reset();
                          }}
                        />
                      </View>
                    </View>
                  )}
                </View>
              ))}
            </Card>
            {!editing && <Card title="Новая привычка">{form(false)}</Card>}
          </>
        }
        secondary={
          <>
            <MonthGrid
              title="Календарь привычек"
              selected={selected}
              marks={
                new Map(
                  [...marked].map((date) => [
                    date,
                    shining.has(date) ? 'Сияющий день' : 'Привычки выполнены',
                  ]),
                )
              }
              tone={(date) =>
                shining.has(date)
                  ? 'gold'
                  : marked.has(date)
                    ? 'lilac'
                    : undefined
              }
              decoration={(date) => (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                  }}
                >
                  {data.habits
                    .filter((item) => item.dates.includes(date))
                    .slice(0, 4)
                    .map((item) => (
                      <HabitBadge key={item.id} icon={item.icon} small />
                    ))}
                </View>
              )}
              move={setSelected}
              select={setSelected}
            />
            <Card title="✧ Сияющий день">
              <Text style={styles.muted}>
                Золотая обложка — выполнены все привычки.
              </Text>
              {data.habits
                .filter((item) => item.dates.includes(selected))
                .map((item) => (
                  <HabitRow key={item.id} habit={item} />
                ))}
            </Card>
          </>
        }
      />
      {picker && (
        <HabitIconPicker
          selected={icon}
          onSelect={(next) => {
            setIcon(next);
            setPicker(false);
          }}
          close={() => setPicker(false)}
        />
      )}
    </>
  );
}
