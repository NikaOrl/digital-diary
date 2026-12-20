import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Diary,
  type HabitIcon,
  habitsOn,
  id,
  saveItem,
  shift,
  toggleHabitDate,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { HabitBadge, habitIconLabel, habitTint } from '../ui/HabitBadge';
import { HabitRow } from '../ui/HabitRow';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { CalendarMonth } from './CalendarMonth';
import { HabitIconPicker } from './HabitIconPicker';
import { YearHeatmap } from './trackers/TrackerHeatmap';

const habitColors = [
  ['Шалфей', '#DCEBC9'],
  ['Сирень', '#ECDCF4'],
  ['Небо', '#D8EDF4'],
  ['Лаванда', '#D7CEF2'],
  ['Роза', '#F6D9D8'],
  ['Мёд', '#F7E1AC'],
  ['Персик', '#F4CBAC'],
  ['Мята', '#BEE5D7'],
  ['Коралл', '#F7B9B0'],
  ['Василёк', '#BECBF2'],
  ['Олива', '#D8DAA5'],
  ['Песок', '#E3CEB3'],
] as const;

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
  const [yearView, setYearView] = useState(false);
  const [colorPicker, setColorPicker] = useState(false);
  const [color, setColor] = useState(habitTint());
  const [icon, setIcon] = useState<HabitIcon>('sprout');
  const [editing, setEditing] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const [picker, setPicker] = useState(false);
  const [selectedDate, setSelected] = useState<string>();
  const selected = selectedDate ?? today;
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
  const marks = useMemo(() => {
    const byDate = new Map<string, { colors: string[]; label: string }>();
    for (const habit of data.habits) {
      const tint = habitTint(habit.icon, habit.color);
      for (const date of habit.dates) {
        const previous = byDate.get(date);
        if (previous) {
          previous.colors.push(tint);
          previous.label += `, ${habit.title}`;
        } else {
          byDate.set(date, { colors: [tint], label: habit.title });
        }
      }
    }
    return byDate;
  }, [data.habits]);

  const counts = new Map<
    string,
    { done: number; count: number; colors: string[] }
  >();
  if (!yearView) {
    for (
      let day = `${month}-01`;
      day.startsWith(month) && day <= today;
      day = shift(day, 1)
    ) {
      const count = habitsOn(data, day).length;
      const colors = marks.get(day)?.colors ?? [];
      if (count || colors.length) {
        counts.set(day, {
          done: colors.length,
          count: Math.max(count, colors.length),
          colors,
        });
      }
    }
  }

  function reset() {
    setEditing(undefined);
    setName('');
    setIcon('sprout');
    setColor(habitTint());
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
          color,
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
          style={[styles.button, styles.row, { backgroundColor: color }]}
          onPress={() => setPicker(true)}
        >
          <HabitBadge icon={icon} />
          <Text style={styles.buttonLabel}>{habitIconLabel(icon)}</Text>
        </TouchPressable>
        <Button
          label="Цвет"
          onPress={() => setColorPicker(true)}
          style={{ backgroundColor: color }}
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
                  Меняй название, иконку и цвет. Отметки сохранятся.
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
                              setColor(habitTint(item.icon, item.color));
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
          <>
            <View style={styles.row}>
              <Button
                label="Месяц"
                active={!yearView}
                onPress={() => setYearView(false)}
              />
              <Button
                label="Год"
                active={yearView}
                onPress={() => setYearView(true)}
              />
            </View>
            {yearView ? (
              <Card title="Привычки за год">
                <View style={styles.row}>
                  <Button
                    icon="‹"
                    accessibilityLabel="Предыдущий год привычек"
                    disabled={selected.slice(0, 4) <= '1900'}
                    onPress={() =>
                      setSelected(`${Number(selected.slice(0, 4)) - 1}-01-01`)
                    }
                  />
                  <Text style={styles.heading}>{selected.slice(0, 4)}</Text>
                  <Button
                    icon="›"
                    accessibilityLabel="Следующий год привычек"
                    disabled={selected.slice(0, 4) >= today.slice(0, 4)}
                    onPress={() =>
                      setSelected(`${Number(selected.slice(0, 4)) + 1}-01-01`)
                    }
                  />
                </View>
                <YearHeatmap
                  title="Привычки"
                  marks={marks}
                  year={selected.slice(0, 4)}
                  day={selected}
                  today={today}
                  onSelectDay={setSelected}
                />
              </Card>
            ) : (
              <CalendarMonth
                today={today}
                selected={selected}
                habitCounts={counts}
                choose={setSelected}
              />
            )}
          </>
        }
      />
      {colorPicker && (
        <EditorDialog onClose={() => setColorPicker(false)}>
          <DialogPanel
            journal
            title="Цвет привычки"
            onClose={() => setColorPicker(false)}
          >
            <View style={styles.row}>
              {habitColors.map(([label, shade]) => (
                <Button
                  key={shade}
                  label={label}
                  accessibilityLabel={`Цвет: ${label}`}
                  style={{
                    backgroundColor: shade,
                    borderColor: color === shade ? '#234033' : shade,
                    borderWidth: 2,
                  }}
                  onPress={() => {
                    setColor(shade);
                    setColorPicker(false);
                  }}
                />
              ))}
            </View>
          </DialogPanel>
        </EditorDialog>
      )}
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
