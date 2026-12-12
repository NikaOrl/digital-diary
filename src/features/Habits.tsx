import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Diary,
  type HabitIcon,
  habitsOn,
  id,
  saveItem,
  shift,
  streak,
  toggleHabitDate,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { HabitBadge, habitIconLabel, habitTint } from '../ui/HabitBadge';
import { HabitRow } from '../ui/HabitRow';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { CalendarMonth } from './CalendarMonth';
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
  const active = habitsOn(data, mode ? today : selected);
  const completed = active.filter((habit) =>
    habit.dates.includes(selected),
  ).length;
  const month = selected.slice(0, 7);
  const dayFormat = new Intl.DateTimeFormat('ru', {
    day: 'numeric',
    month: 'long',
  });
  const selectedLabel = dayFormat.format(new Date(`${selected}T12:00:00`));
  const counts = new Map<string, { done: number; count: number }>();
  for (
    let day = `${month}-01`;
    day.startsWith(month) && day <= today;
    day = shift(day, 1)
  ) {
    const habits = habitsOn(data, day);
    if (habits.length)
      counts.set(day, {
        done: habits.filter((habit) => habit.dates.includes(day)).length,
        count: habits.length,
      });
  }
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
        <TouchPressable
          accessibilityRole="button"
          accessibilityLabel={`Выбрать иконку: ${habitIconLabel(icon)}`}
          style={[
            styles.button,
            styles.row,
            { backgroundColor: habitTint(icon) },
          ]}
          onPress={() => setPicker(true)}
        >
          <HabitBadge icon={icon} />
          <Text style={styles.buttonLabel}>{habitIconLabel(icon)}</Text>
        </TouchPressable>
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
              title={
                mode
                  ? 'Редактирование'
                  : selected === today
                    ? 'Привычки сегодня'
                    : `Привычки · ${selectedLabel}`
              }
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
                {mode
                  ? 'Управление активными привычками'
                  : `${completed} из ${active.length} отмечено`}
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
                    detail={`Серия · ${streak(item.dates, mode ? today : selected, data.restDays)} дн.`}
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
                      ) : selected <= today ? (
                        <Checkbox
                          label={`Отметить за ${selectedLabel} — ${item.title}`}
                          checked={item.dates.includes(selected)}
                          onToggle={() =>
                            setData((current) =>
                              selected <= today &&
                              habitsOn(current, selected).some(
                                (habit) => habit.id === item.id,
                              )
                                ? toggleHabitDate(current, item.id, selected)
                                : current,
                            )
                          }
                        />
                      ) : null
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
          <CalendarMonth
            today={today}
            selected={selected}
            habitCounts={counts}
            choose={setSelected}
          />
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
