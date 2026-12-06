import { useState } from 'react';
import { Image, Switch, Text, View } from 'react-native';
import { Button, Card } from '../ui/components';
import { addToDay, availableForToday, clearMainTask, dayLimit, taskDetails, tasksForDay } from '../planning/dayPlan';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { balance, formatPoints, habitsOn, streak, toggleHabitDate, wordOfDay, type Day, type Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';

import { useCalendarMonth } from '../data/googleCalendar';
import { CalendarSchedule } from './CalendarSchedule';
import { HabitBadge } from '../ui/HabitBadge';
import { FocusSummary } from './FocusSummary';
import { FocusCard } from './FocusCard';

export function Today({ data, setData, now, today, wide, openHabits, openTasks, openPast, openTimer, timerBusy }: {
  data: Diary; setData: UpdateDiary; now: number; today: string; wide: boolean; openHabits: () => void; openTasks: () => void; openPast: () => void; openTimer: (taskId: string) => void; timerBusy: boolean;
}) {
  const calendar = useCalendarMonth(today);
  const habits = habitsOn(data, today);
  const [showPlan, setShowPlan] = useState(false);
  const day = data.days[today] ?? {};
  const tasks = tasksForDay(data, today);
  const main = tasks.find(task => task.id === day.mainTaskId);
  const candidates = availableForToday(data, today).slice(0, 3);
  const completed = tasks.filter(task => task.done).length;
  const points = balance(data);
  const dailyWord = wordOfDay([...(data.languages?.Нидерландский?.words ?? []), ...(data.languages?.Английский?.words ?? [])], today);
  const progress = tasks.length ? completed / tasks.length : 0;
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  const updateDay = (delta: Day) => setData(current => ({
    ...current, days: { ...current.days, [today]: { ...current.days[today], ...delta } },
  }));
  return <>
    <View style={[styles.hero, wide && styles.heroWide]}>
      <Text style={styles.date}>{new Intl.DateTimeFormat('ru', { dateStyle: 'full' }).format(now)}</Text>
      <Text accessibilityRole="header" style={[styles.headline, wide && styles.headlineWide]}>
        {greeting}
      </Text>
    </View>
    <Card title="У Клубочка важная миссия">
      <View style={styles.group}>
        <View style={styles.track} accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
          <View style={styles.yarnTrack}><View style={[styles.yarnFill, { width: `${progress * 100}%` }]} /></View>
          <View style={styles.catRail}>
            <Image accessible={false} source={require('../ui/assets/MqZ5a.png')} style={[styles.cat, { left: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.yarn}>🧶</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.muted}>{completed} из {tasks.length} задач</Text>
          <Text style={styles.points}>{formatPoints(points)}</Text>
        </View>
      </View>
    </Card>
    {!wide && <CalendarSchedule calendar={calendar} date={today} mode="today" />}
    <SectionColumns primary={<>
        <Card title="Старт дня">
          {(['energy', 'mood'] as const).map(key => <View key={key} style={styles.group}>
            <Text style={styles.muted}>{key === 'energy' ? 'Энергия' : 'Настроение'}</Text>
            <View style={styles.row}>{[1, 2, 3, 4, 5].map(value =>
              <Button key={value} label={String(value)} active={day[key] === value} onPress={() => updateDay({ [key]: value })} />,
            )}</View>
          </View>)}
          <Text accessibilityRole="header" style={styles.heading}>Главное дело</Text>
          {main ? <View style={styles.row}>
            <Text style={styles.taskTitle}>{main.title}</Text>
            <Button label="Снять отметку главного дела" onPress={() => setData(current => clearMainTask(current, today))} />
          </View> : <>
            <Text style={styles.muted}>{candidates.length ? 'Самые старые незавершённые дела' : 'Добавь дело в общий список.'}</Text>
            {candidates.map(task => <Button key={task.id} label={task.title}
              accessibilityLabel={`Выбрать главным — ${task.title}`}
              disabled={task.inPlan === false && tasks.length >= dayLimit}
              onPress={() => setData(current => addToDay(current, task.id, today, true))} />)}
          </>}
          {!!day.priority && <Text style={styles.muted}>Заметка к главному делу · {day.priority}</Text>}
        </Card>
        {(day.energy ?? 5) > 2 || showPlan ? <>
          <Card title="План на сегодня">
            <Text style={styles.points}>{tasks.length} из {dayLimit}</Text>
            {!tasks.length && <Text style={styles.muted}>Выбери дела из общего списка.</Text>}
            {tasks.map(task => <View key={task.id} style={styles.task}>
              <View style={styles.row}>
                <Button label={task.done ? '✓' : '○'} active={task.done}
                  accessibilityLabel={(task.done ? 'Снять отметку: ' : 'Выполнить: ') + task.title}
                  onPress={() => setData(current => ({
                    ...current, tasks: current.tasks.map(item => item.id === task.id && item.inPlan !== false && item.date === today
                      ? { ...item, done: !item.done, completedOn: item.done ? undefined : today } : item),
                  }))} />
                <Text style={[styles.taskTitle, task.done && styles.crossed]}>{task.title}</Text>
              </View>
              <Text style={styles.muted}>{task.id === main?.id ? 'Главное дело' : task.source?.kind === 'content' ? `Контент · добавлено ${task.createdOn ?? task.date}` : taskDetails(task)}</Text>
              {task.source?.kind === 'content' && !task.done && <Button label="Таймер" accessibilityLabel={`Таймер — ${task.title}`} disabled={timerBusy} onPress={() => openTimer(task.id)} />}
            </View>)}
            <Button label="Открыть список дел" onPress={openTasks} />
          </Card>
          {(day.energy ?? 5) <= 2 && <Button label="Свернуть план" onPress={() => setShowPlan(false)} />}
        </> : <Button label="Показать полный план" onPress={() => setShowPlan(true)} />}
        <Card title="Наклейки в календаре">
          <Text style={styles.muted}>{main?.done ? '✦ Главное дело выполнено' : 'Главное дело'}</Text>
          <Text style={styles.muted}>{tasks.length > 0 && completed === tasks.length ? '✦ Все дела выполнены' : 'Все дела'}</Text>
          <Button label="Открыть «Прошлое»" onPress={openPast} />
        </Card>
      </>} secondary={<>
        {wide && <CalendarSchedule calendar={calendar} date={today} mode="today" />}
        <FocusCard data={data} setData={setData} now={now} today={today} />
        <FocusSummary focus={data.focus} today={today} />
        {dailyWord && <Card title="Слово дня">
          <Text style={styles.heading}>{dailyWord.emoji} {dailyWord.french}</Text>
          <Text style={styles.muted}>{dailyWord.translation}</Text>
        </Card>}
        <Card title="Привычки сегодня">
          {!habits.length && <Button label="Добавить привычку" onPress={openHabits} />}
          {habits.length > 0 && <Text style={styles.muted}>
            Отмечено {habits.filter(habit => habit.dates.includes(today)).length} из {habits.length}
          </Text>}
          {habits.map(habit => <View key={habit.id} style={styles.habitRow}>
            <HabitBadge icon={habit.icon} />
            <View style={styles.habitDetails}>
              <Text style={styles.taskTitle}>{habit.title}</Text>
              {!!habit.anchor && <Text style={styles.muted}>{habit.anchor}</Text>}
              <Text style={styles.muted}>Серия · {streak(habit.dates, today, data.restDays)} дн.</Text>
            </View>
            <Switch accessibilityLabel={habit.title} value={habit.dates.includes(today)}
              thumbColor="#FFFEFC" trackColor={{ false: '#DDE5D8', true: '#1F3A12' }}
              onValueChange={() => setData(current => toggleHabitDate(current, habit.id, today))} />
          </View>)}
        </Card>

      </>} />
  </>;
}
