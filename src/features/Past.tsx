import { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { type Diary, habitsOn, id, isDiaryDate, shift } from '../../diary';
import { useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { dayLimit, tasksForDay, transferTasks } from '../planning/dayPlan';
import { Button, Card } from '../ui/components';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { archiveArt, ArchiveCalendar, archiveMonth } from './ArchiveCalendar';
import { CalendarSchedule } from './CalendarSchedule';
import { dailyFocusGoal } from './FocusSummary';

const fullDate = new Intl.DateTimeFormat('ru', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const dateLabel = (date: string) => {
  const label = fullDate.format(new Date(`${date}T12:00:00`));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export function Past({
  data,
  setData,
  today,
  openToday,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  openToday: () => void;
}) {
  const [selected, setSelected] = useState(() => shift(today, -1));
  const [target, setTarget] = useState(today);
  const [changingDate, setChangingDate] = useState(false);
  const wide = useWindowDimensions().width >= 920;
  const [picked, setPicked] = useState<string[]>([]);
  const calendar = useCalendarMonth(selected);
  const sports = new Map(
    calendar.events
      .filter((event) => event.kind === 'Спорт')
      .map((event) => [event.date, 'mint' as 'mint' | 'gold']),
  );
  for (const workout of data.workouts ?? []) sports.set(workout.date, 'gold');
  const workouts =
    data.workouts?.filter((item) => item.date === selected) ?? [];
  const sportsEvents = calendar.events.filter(
    (event) => event.date === selected && event.kind === 'Спорт',
  );
  const habits = habitsOn(data, selected);
  const tasks = tasksForDay(data, selected);
  const finished = tasks.filter((task) => task.done);
  const remaining = tasks.filter((task) => !task.done);
  const eligible = remaining.filter((task) => !task.transferredTo);
  const selectedIds = eligible
    .filter((task) => picked.includes(task.id))
    .map((task) => task.id);
  const day = data.days[selected];
  const mainDone = finished.some((task) => task.id === day?.mainTaskId);
  const validTarget = isDiaryDate(target) && target >= today;
  const targetCount = validTarget ? tasksForDay(data, target).length : 0;
  const overflow = validTarget && targetCount + selectedIds.length > dayLimit;
  const archived = selected < today;

  const month = selected.slice(0, 7);
  const daily = new Map<
    string,
    { count: number; done: number; mainDone: boolean }
  >();
  for (const task of data.tasks) {
    if (task.inPlan === false || !task.date.startsWith(month)) continue;
    const entry = daily.get(task.date) ?? {
      count: 0,
      done: 0,
      mainDone: false,
    };
    entry.count++;
    if (task.done) {
      entry.done++;
      if (data.days[task.date]?.mainTaskId === task.id) entry.mainDone = true;
    }
    daily.set(task.date, entry);
  }
  const full = [...daily].filter(
    ([date, entry]) => date < today && entry.done === entry.count,
  );
  const goalMinutes = data.focus[selected] ?? 0;
  const award =
    tasks.length > 0 && finished.length === tasks.length
      ? 'all'
      : mainDone
        ? 'main'
        : undefined;

  function choose(date: string) {
    setSelected(date);
    setPicked([]);
  }

  return (
    <>
      <View style={[styles.hero, wide && styles.heroWide, local.hero]}>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.sectionLabel}>АРХИВ ДНЕВНИКА</Text>
            <Text
              accessibilityRole="header"
              style={[styles.headline, wide && styles.headlineWide]}
            >
              Прошлое
            </Text>
            <Text style={styles.smallLabel}>
              {wide
                ? 'Выбери день, чтобы посмотреть, как он прошёл'
                : 'Прогресс по дням'}
            </Text>
          </View>
          {wide && (
            <View style={styles.heroStat}>
              <Text style={styles.sectionLabel}>
                {archiveMonth(selected).toUpperCase()}
              </Text>
              <Text style={styles.smallLabel}>
                Полностью выполнено · {full.length}
              </Text>
            </View>
          )}
          <Image
            source={archiveArt.stamp}
            accessible={false}
            style={local.heroStamp}
          />
        </View>
      </View>
      <SectionColumns
        primaryWeight={1.45}
        primary={
          <ArchiveCalendar
            selected={selected}
            today={today}
            days={daily}
            focus={data.focus}
            goal={dailyFocusGoal}
            sport={sports}
            choose={choose}
          />
        }
        secondary={
          <>
            <Card
              title={dateLabel(selected)}
              accessory={
                archived ? <Text style={local.archived}>АРХИВ</Text> : undefined
              }
            >
              {!archived ? (
                <>
                  <Text style={styles.muted}>
                    {selected === today
                      ? 'Сегодняшний день ещё идёт.'
                      : 'Этот день ещё не наступил.'}
                  </Text>
                  <Button label="Открыть «Сегодня»" onPress={openToday} />
                </>
              ) : (
                <>
                  <Text style={styles.smallLabel}>
                    ♙ Записи этого дня нельзя изменить
                  </Text>
                  <View style={styles.metricRow}>
                    {[
                      [
                        `${finished.length} из ${tasks.length}`,
                        'Дела',
                        '#E0EDCF',
                      ],
                      [
                        `${habits.filter((habit) => habit.dates.includes(selected)).length} из ${habits.length}`,
                        'Привычки',
                        '#F0F3EB',
                      ],
                      [
                        `${goalMinutes}/${dailyFocusGoal} мин`,
                        'Фокус / цель',
                        '#EEE6F4',
                      ],
                    ].map(([value, title, bg]) => (
                      <View
                        key={title}
                        style={[styles.metricBox, { backgroundColor: bg }]}
                      >
                        <Text style={local.metric}>{value}</Text>
                        <Text style={styles.smallLabel}>{title}</Text>
                        {title === 'Фокус / цель' && (
                          <View style={local.focusTrack}>
                            <View
                              style={[
                                local.focusFill,
                                {
                                  width: `${Math.min(1, goalMinutes / dailyFocusGoal) * 100}%`,
                                },
                              ]}
                            />
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                  {award && (
                    <View
                      style={[
                        local.award,
                        award === 'all' && { backgroundColor: '#F2EAF4' },
                      ]}
                    >
                      <Image source={archiveArt[award]} style={local.sticker} />
                      <View>
                        <Text style={[styles.journalHeading, local.awardTitle]}>
                          {award === 'all'
                            ? 'Все дела сделаны!'
                            : 'Главное сделано!'}
                        </Text>
                        <Text style={styles.smallLabel}>
                          {award === 'all'
                            ? 'Цветок уже в календаре'
                            : 'Звезда уже в календаре'}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={local.finished}>
                    <Text style={local.metric}>Выполнено</Text>
                    {finished.length ? (
                      finished.map((task) => (
                        <Text key={task.id} style={styles.smallLabel}>
                          ✓ {task.title}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.smallLabel}>Нет выполненных дел</Text>
                    )}
                  </View>
                </>
              )}
            </Card>
            {archived && (workouts.length > 0 || sportsEvents.length > 0) && (
              <View style={[styles.hero, styles.sportCover]}>
                <View style={styles.headerRow}>
                  <View style={styles.headerCopy}>
                    <Text style={styles.sectionLabel}>
                      СПОРТ /{' '}
                      {dateLabel(selected).split(', ').at(-1)?.toUpperCase()}
                    </Text>
                    {[...workouts, ...sportsEvents].map((item) => (
                      <Text key={item.id} style={styles.journalHeading}>
                        {item.title}
                      </Text>
                    ))}
                  </View>
                  <Image
                    source={archiveArt[workouts.length ? 'gold' : 'mint']}
                    style={local.sportIcon}
                  />
                </View>
              </View>
            )}
            {archived && (
              <CalendarSchedule
                calendar={calendar}
                date={selected}
                mode="past"
              />
            )}
            {archived && remaining.length > 0 && (
              <Card title={`Не выполнено · ${remaining.length}`}>
                <Text style={styles.muted}>
                  Перенос не меняет статистику прошлого дня.
                </Text>
                {remaining.map((task) =>
                  task.transferredTo ? (
                    <Text key={task.id} style={styles.muted}>
                      {task.title} · перенесено
                    </Text>
                  ) : (
                    <Pressable
                      key={task.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Выбрать для переноса — ${task.title}`}
                      accessibilityState={{ checked: picked.includes(task.id) }}
                      style={local.transferRow}
                      onPress={() =>
                        setPicked((current) =>
                          current.includes(task.id)
                            ? current.filter((id) => id !== task.id)
                            : [...current, task.id],
                        )
                      }
                    >
                      <Text style={styles.smallLabel}>
                        {picked.includes(task.id) ? '☑' : '□'} {task.title}
                      </Text>
                    </Pressable>
                  ),
                )}
                {!!eligible.length && (
                  <>
                    <Text style={styles.smallLabel}>Куда перенести</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Выбрать дату переноса"
                      accessibilityState={{ expanded: changingDate }}
                      onPress={() => setChangingDate(!changingDate)}
                      style={[local.transferRow, styles.progressMeta]}
                    >
                      <Text style={styles.buttonLabel}>
                        ▦{' '}
                        {target === today
                          ? 'Сегодня'
                          : isDiaryDate(target)
                            ? dateLabel(target)
                            : 'Указать дату'}
                      </Text>
                      <Text style={styles.smallLabel}>⌄</Text>
                    </Pressable>
                    {changingDate && (
                      <TextInput
                        accessibilityLabel="Куда перенести"
                        placeholder="ГГГГ-ММ-ДД"
                        value={target}
                        onChangeText={setTarget}
                        style={styles.input}
                      />
                    )}
                    <Text style={overflow ? styles.error : styles.muted}>
                      {!validTarget
                        ? 'Укажи сегодня или будущую дату.'
                        : overflow
                          ? 'На выбранную дату помещается не больше пяти дел.'
                          : `После переноса: ${targetCount + selectedIds.length} из ${dayLimit} дел.`}
                    </Text>
                    <Button
                      label={
                        selectedIds.length
                          ? `Перенести · ${selectedIds.length}`
                          : 'Перенести дела'
                      }
                      active
                      disabled={!selectedIds.length || !validTarget || overflow}
                      onPress={() => {
                        const copies = new Map(
                          selectedIds.map((taskId) => [taskId, id()]),
                        );
                        setData((current) =>
                          transferTasks(
                            current,
                            selected,
                            target,
                            today,
                            copies,
                          ),
                        );
                        setPicked([]);
                      }}
                    />
                  </>
                )}
              </Card>
            )}
          </>
        }
      />
    </>
  );
}

const local = StyleSheet.create({
  hero: { backgroundColor: '#F1DFF1' },
  heroStamp: { width: 50, height: 50, resizeMode: 'contain' },
  archived: {
    backgroundColor: '#F0F3EB',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    color: '#53634E',
    fontSize: 10,
    fontWeight: '800',
  },
  metric: { color: '#1F3A12', fontWeight: '800', fontSize: 13 },
  focusTrack: {
    height: 4,
    backgroundColor: '#DDCEE7',
    borderRadius: 3,
    overflow: 'hidden',
  },
  focusFill: { height: 4, backgroundColor: '#A76FB2' },
  award: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFF2D6',
    padding: 7,
    borderRadius: 10,
  },
  sticker: { width: 26, height: 26 },
  awardTitle: { fontSize: 15 },
  finished: {
    borderTopWidth: 1,
    borderColor: '#DFE5D9',
    paddingTop: 9,
    gap: 3,
  },
  sportIcon: { width: 37, height: 37, resizeMode: 'contain' },
  transferRow: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: '#F0F3EB',
  },
});
