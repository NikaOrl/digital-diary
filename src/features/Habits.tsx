import { useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';

import {
  type Diary,
  type HabitIcon,
  habitIcons,
  habitsOn,
  id,
  saveItem,
  streak,
  toggleHabitDate,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { HabitBadge, stickers } from '../ui/HabitBadge';
import { MonthGrid } from '../ui/MonthGrid';
import { SectionColumns } from '../ui/SectionColumns';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';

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
  const icons = (
    <View style={styles.row}>
      {habitIcons.map((k) => (
        <Button
          key={k}
          label={stickers[k][0]}
          accessibilityLabel={stickers[k][3]}
          active={k === icon}
          style={k === icon ? undefined : { backgroundColor: stickers[k][1] }}
          onPress={() => setIcon(k)}
        />
      ))}
    </View>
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
      {(picker || edit) && (
        <>
          <Text style={styles.muted}>Иконка для календаря</Text>
          {icons}
        </>
      )}
      <View style={styles.row}>
        {!edit && (
          <Button
            label={`${stickers[icon][0]} Иконка`}
            onPress={() => setPicker(!picker)}
          />
        )}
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
      <SectionHeader
        title="Привычки"
        subtitle={`${completed} из ${active.length} отмечено сегодня`}
      />
      <SectionColumns
        primary={
          <>
            <Card
              title={mode ? 'Редактирование' : 'Привычки сегодня'}
              journal={mode}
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
                  <View style={styles.habitRow}>
                    <HabitBadge icon={item.icon} />
                    <View style={styles.habitDetails}>
                      <Text style={styles.heading}>{item.title}</Text>
                      <Text style={styles.muted}>
                        Серия · {streak(item.dates, today, data.restDays)} дн.
                      </Text>
                    </View>
                    {mode ? (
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
                      <Switch
                        accessibilityLabel={`Отметить сегодня — ${item.title}`}
                        value={item.dates.includes(today)}
                        trackColor={{ false: '#DDE5D8', true: '#1F3A12' }}
                        thumbColor="#F3E6F6"
                        onValueChange={() =>
                          setData((current) =>
                            toggleHabitDate(current, item.id, today),
                          )
                        }
                      />
                    )}
                  </View>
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
                      <HabitBadge key={item.id} icon={item.icon} tiny />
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
                  <View key={item.id} style={styles.row}>
                    <HabitBadge icon={item.icon} />
                    <Text style={styles.muted}>{item.title}</Text>
                  </View>
                ))}
            </Card>
          </>
        }
      />
    </>
  );
}
