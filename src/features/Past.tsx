import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { habitsOn, id, isDiaryDate, shift, type Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { dayLimit, tasksForDay, transferTasks } from '../planning/dayPlan';
import { Button, Card } from '../ui/components';
import { MonthGrid } from '../ui/MonthGrid';
import { SectionColumns } from '../ui/SectionColumns';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';

import { useCalendarMonth } from '../data/googleCalendar';
import { CalendarSchedule } from './CalendarSchedule';
import { dailyFocusGoal } from './FocusSummary';

const fullDate = new Intl.DateTimeFormat('ru', { dateStyle: 'full' });

export function Past({ data, setData, today, openToday }: {
  data: Diary; setData: UpdateDiary; today: string; openToday: () => void;
}) {
  const [selected, setSelected] = useState(() => shift(today, -1));
  const [target, setTarget] = useState(today);
  const [picked, setPicked] = useState<string[]>([]);
  const calendar = useCalendarMonth(selected);
  const sports = new Map(calendar.events.filter(event => event.kind === 'Спорт').map(event => [event.date, 'mint' as 'mint' | 'gold']));
  for (const workout of data.workouts ?? []) sports.set(workout.date, 'gold');
  const workouts = data.workouts?.filter(item => item.date === selected) ?? [];
  const sportsEvents = calendar.events.filter(event => event.date === selected && event.kind === 'Спорт');
  const habits = habitsOn(data, selected);
  const tasks = tasksForDay(data, selected);
  const finished = tasks.filter(task => task.done);
  const remaining = tasks.filter(task => !task.done);
  const eligible = remaining.filter(task => !task.transferredTo);
  const selectedIds = eligible.filter(task => picked.includes(task.id)).map(task => task.id);
  const day = data.days[selected];
  const mainDone = finished.some(task => task.id === day?.mainTaskId);
  const validTarget = isDiaryDate(target) && target >= today;
  const targetCount = validTarget ? tasksForDay(data, target).length : 0;
  const overflow = validTarget && targetCount + selectedIds.length > dayLimit;
  const archived = selected < today;

  const month = selected.slice(0, 7);
  const daily = new Map<string, { count: number; done: number; mainDone: boolean }>();
  for (const task of data.tasks) {
    if (task.inPlan === false || !task.date.startsWith(month)) continue;
    const entry = daily.get(task.date) ?? { count: 0, done: 0, mainDone: false };
    entry.count++;
    if (task.done) {
      entry.done++;
      if (data.days[task.date]?.mainTaskId === task.id) entry.mainDone = true;
    }
    daily.set(task.date, entry);
  }
  const marks = new Map<string, string>();
  const details = new Map<string, string>();
  const full = [...daily].filter(([date, entry]) => date < today && entry.done === entry.count);
  for (const [date, entry] of daily) {
    const focus = data.focus[date] ?? 0;
    details.set(date, `${entry.done}/${entry.count} · ${focus}/${dailyFocusGoal}`);
    if (entry.done === entry.count || entry.mainDone) {
      marks.set(date, entry.done === entry.count ? 'Все дела выполнены' : 'Главное дело выполнено');
    }
  }
  for (const [date, minutes] of Object.entries(data.focus)) {
    if (date.startsWith(month) && !details.has(date)) details.set(date, `${minutes}/${dailyFocusGoal}`);
  }

  function choose(date: string) {
    setSelected(date);
    setPicked([]);
  }

  return <>
    <SectionHeader title="Прошлое" subtitle={`Выбери день · полностью выполнено за месяц: ${full.length}`} />
    <SectionColumns primary={<>
      <MonthGrid title="Месячный календарь" selected={selected} marks={marks} details={details} move={choose} select={choose}
        tone={date => sports.get(date) ?? (marks.has(date) ? 'lilac' : undefined)}
        decoration={date => <Text style={styles.calendarMark}>{marks.get(date) === 'Все дела выполнены' ? '✿' : marks.has(date) ? '★' : ''}{sports.has(date) ? ' ◆' : ''}</Text>} />
      <Text style={styles.muted}>★ Главное дело · ✿ Все дела · ◆ Спорт: мятный — расписание, золотой — вручную. В ячейке — дела и фокус из цели.</Text>
    </>} secondary={<>
      <Card title={fullDate.format(new Date(selected + 'T12:00:00'))}>
        {!archived ? <>
          <Text style={styles.muted}>{selected === today ? 'Сегодняшний день ещё идёт.' : 'Этот день ещё не наступил.'}</Text>
          <Button label="Открыть «Сегодня»" onPress={openToday} />
        </> : <>
          <Text style={styles.sectionLabel}>АРХИВ · ТОЛЬКО ПРОСМОТР</Text>
          <View style={styles.row}>
            <Text style={styles.points}>Дела · {finished.length} из {tasks.length}</Text>
            <Text style={styles.points}>Привычки · {habits.filter(habit => habit.dates.includes(selected)).length} из {habits.length}</Text>
            <Text style={styles.points}>Фокус · {data.focus[selected] ?? 0} / {dailyFocusGoal} мин</Text>
          </View>
          {mainDone && <Text style={styles.muted}>✦ Главное дело выполнено</Text>}
          {tasks.length > 0 && finished.length === tasks.length && <Text style={styles.muted}>✦ Все дела выполнены</Text>}
          {finished.map(task => <Text key={task.id} style={styles.muted}>✓ {task.title}</Text>)}

        </>}
      </Card>
      {archived && (workouts.length > 0 || sportsEvents.length > 0) && <View style={[styles.hero, { backgroundColor: '#CDE8CC' }]}>
        <Text style={styles.sectionLabel}>◆ СПОРТИВНЫЙ ДЕНЬ</Text>
        {[...workouts, ...sportsEvents].map(item => <Text key={item.id} style={styles.heading}>{item.title} · {item.time}{'minutes' in item ? ` · ${item.minutes} мин` : ' · из расписания'}</Text>)}
      </View>}
      {archived && <CalendarSchedule calendar={calendar} date={selected} mode="past" />}
      {archived && remaining.length > 0 && <Card title={`Не выполнено · ${remaining.length}`}>
        <Text style={styles.muted}>Перенос не меняет статистику прошлого дня.</Text>
        {remaining.map(task => task.transferredTo ?
          <Text key={task.id} style={styles.muted}>{task.title} · перенесено</Text> :
          <Button key={task.id} label={task.title} accessibilityLabel={`Выбрать для переноса — ${task.title}`}
            active={picked.includes(task.id)} onPress={() => setPicked(current => current.includes(task.id)
              ? current.filter(id => id !== task.id) : [...current, task.id])} />)}
        {!!eligible.length && <>
          <TextInput accessibilityLabel="Куда перенести" placeholder="ГГГГ-ММ-ДД"
            value={target} onChangeText={setTarget} style={styles.input} />
          <Text style={overflow ? styles.error : styles.muted}>
            {!validTarget ? 'Укажи сегодня или будущую дату.' : overflow
              ? 'На выбранную дату помещается не больше пяти дел.'
              : `После переноса: ${targetCount + selectedIds.length} из ${dayLimit} дел.`}
          </Text>
          <Button label={selectedIds.length ? `Перенести · ${selectedIds.length}` : 'Перенести дела'} active
            disabled={!selectedIds.length || !validTarget || overflow} onPress={() => {
              const copies = new Map(selectedIds.map(taskId => [taskId, id()]));
              setData(current => transferTasks(current, selected, target, today, copies));
              setPicked([]);
            }} />
        </>}
      </Card>}
    </>} />
  </>;
}
