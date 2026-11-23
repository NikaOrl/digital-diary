import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AppState, Pressable, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { balance, dateKey, decode, id, initial, shift, streak, type Day, type Diary, type Task } from './diary';

const storageKey = 'digital-diary:v1';
const tabs = ['Сегодня', 'Неделя', 'Привычки', 'Награды'] as const;
type Tab = typeof tabs[number];

function Button({ label, onPress, active = false, disabled = false }: {
  label: string; onPress: () => void; active?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.button, active && styles.active, disabled && styles.disabled]}>
    <Text style={[styles.buttonLabel, active && styles.activeLabel]}>{label}</Text>
  </Pressable>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text style={styles.heading}>{title}</Text>{children}</View>;
}

function DiaryScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const [data, setData] = useState(initial);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('Сегодня');
  const [now, setNow] = useState(Date.now);
  const today = dateKey(new Date(now));
  const [selected, setSelected] = useState(today);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [habitTitle, setHabitTitle] = useState('');
  const [rewardTitle, setRewardTitle] = useState('');
  const [cost, setCost] = useState('');
  const [backup, setBackup] = useState('');
  const [restore, setRestore] = useState<Diary | null>(null);
  const saveQueue = useRef(Promise.resolve());
  const day = data.days[today] ?? {};
  const date = tab === 'Неделя' ? selected : today;
  const tasks = data.tasks.filter(task => task.date === date)
    .sort((left, right) => (left.time || '24:00').localeCompare(right.time || '24:00'));
  const completed = tasks.filter(task => task.done).length;
  const points = balance(data);
  const seconds = data.timer === null ? 1500 : Math.max(0, Math.ceil((data.timer - now) / 1000));
  const weekStart = shift(today, -((new Date(today + 'T12:00:00').getDay() + 6) % 7));
  const selectedWeek = shift(selected, -((new Date(selected + 'T12:00:00').getDay() + 6) % 7));
  const weekdays = Array.from({ length: 7 }, (_, index) => shift(selectedWeek, index));
  const focusMinutes = Object.entries(data.focus).reduce((total, [key, minutes]) =>
    key >= weekStart && key <= today ? total + minutes : total, 0);
  const monthDays = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(storageKey).then(raw => {
      if (mounted) {
        if (raw !== null) setData(decode(raw));
        setReady(true);
      }
    }).catch(() => {
      if (mounted) setError('Дневник не загрузился. Открой приложение заново, чтобы повторить попытку.');
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const snapshot = JSON.stringify(data);
    saveQueue.current = saveQueue.current.then(() => AsyncStorage.setItem(storageKey, snapshot))
      .then(() => setError('')).catch(() => setError('Запись не сохранилась на устройстве.'));
  }, [data, ready]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = setInterval(update, 1000);
    const subscription = AppState.addEventListener('change', update);
    return () => { clearInterval(interval); subscription.remove(); };
  }, []);

  useEffect(() => {
    if (data.timer === null || seconds > 0) return;
    setData(current => {
      if (current.timer === null || current.timer > Date.now()) return current;
      const key = dateKey(new Date(current.timer));
      return { ...current, timer: null, focus: { ...current.focus, [key]: (current.focus[key] ?? 0) + 25 } };
    });
  }, [data.timer, seconds]);

  const updateDay = (delta: Day) => setData(current => ({
    ...current, days: { ...current.days, [today]: { ...current.days[today], ...delta } },
  }));
  const updateTask = (taskId: string, delta: Partial<Task>) => setData(current => ({
    ...current, tasks: current.tasks.map(task => task.id === taskId ? { ...task, ...delta } : task),
  }));
  const clearTaskForm = () => { setTitle(''); setTime(''); setEditing(null); };

  function saveTask() {
    if (!title.trim() || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return;
    if (editing) updateTask(editing, { title: title.trim(), time });
    else {
      const task = { id: id(), title: title.trim(), time, date, done: false };
      setData(current => ({ ...current, tasks: [...current.tasks, task] }));
    }
    clearTaskForm();
  }

  function toggleHabit(habitId: string) {
    setData(current => ({ ...current, habits: current.habits.map(habit => {
      if (habit.id !== habitId) return habit;
      const dates = habit.dates.includes(today) ? habit.dates.filter(key => key !== today) : [...habit.dates, today];
      return { ...habit, dates };
    }) }));
  }

  function redeem(rewardId: string) {
    setData(current => {
      const reward = current.rewards.find(candidate => candidate.id === rewardId);
      if (!reward || reward.redeemed || balance(current) < reward.cost) return current;
      return { ...current, rewards: current.rewards.map(item => item.id === rewardId ? { ...item, redeemed: true } : item) };
    });
  }

  const navigation = <View style={styles.nav}>{tabs.map(item =>
    <Button key={item} label={item} active={tab === item}
      onPress={() => { setTab(item); clearTaskForm(); }} />,
  )}</View>;

  const plan = <Card title={tab === 'Сегодня' ? 'План на сегодня' : 'Задачи на ' + date.slice(8) + '.' + date.slice(5, 7)}>
    {!tasks.length && <Text style={styles.muted}>На этот день пока нет задач.</Text>}
    {tasks.map(task => <View key={task.id} style={styles.task}>
      <View style={styles.row}>
        <Button label={task.done ? '✓' : '○'} active={task.done} onPress={() => updateTask(task.id, { done: !task.done })} />
        <Text style={[styles.taskTitle, task.done && styles.crossed]}>{task.time ? task.time + '  ' : ''}{task.title}</Text>
      </View>
      <View style={styles.row}>
        <Button label="Править" onPress={() => { setEditing(task.id); setTitle(task.title); setTime(task.time); }} />
        {!task.done && <Button label="На следующий день" onPress={() => {
          updateTask(task.id, { date: shift(task.date, 1) });
          if (editing === task.id) clearTaskForm();
        }} />}
        {!task.done && <Button label="Удалить" onPress={() => {
          setData(current => ({ ...current, tasks: current.tasks.filter(item => item.id !== task.id) }));
          if (editing === task.id) clearTaskForm();
        }} />}
      </View>
    </View>)}
    <TextInput accessibilityLabel="Название задачи" placeholder="Название задачи" style={styles.input} value={title} onChangeText={setTitle} />
    <View style={styles.row}>
      <TextInput accessibilityLabel="Время задачи" placeholder="ЧЧ:ММ" style={[styles.input, styles.time]} maxLength={5} value={time} onChangeText={setTime} />
      <Button label={editing ? 'Сохранить' : 'Добавить задачу'} active onPress={saveTask}
        disabled={!title.trim() || (!!time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))} />
      {editing && <Button label="Отмена" onPress={clearTaskForm} />}
    </View>
  </Card>;

  return <SafeAreaView style={styles.shell}>
    <StatusBar barStyle="dark-content" />
    {wide && navigation}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text style={styles.brand}>Тихий день</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!ready && !error && <Text>Открываю дневник…</Text>}
      {ready && tab === 'Сегодня' && <>
        <View style={styles.hero}>
          <Text style={styles.muted}>{new Intl.DateTimeFormat('ru-NL', { dateStyle: 'full' }).format(now)}</Text>
          <Text style={styles.headline}>{day.closed ? 'День закрыт' : 'Как ты сегодня?'}</Text>
          <View style={styles.track}>
            <Text style={[styles.cat, { left: `${tasks.length ? completed / tasks.length * 86 : 0}%` }]}>🐈</Text>
            <Text style={styles.yarn}>🧶</Text>
          </View>
          <Text style={styles.muted}>{completed} из {tasks.length} задач · {points} баллов</Text>
        </View>
        <View style={[styles.columns, wide && styles.wideColumns]}>
          <View style={styles.column}>
            <Card title="Старт дня">
              {(['energy', 'mood'] as const).map(key => <View key={key} style={styles.group}>
                <Text style={styles.muted}>{key === 'energy' ? 'Энергия' : 'Настроение'}</Text>
                <View style={styles.row}>{[1, 2, 3, 4, 5].map(value =>
                  <Button key={value} label={String(value)} active={day[key] === value} onPress={() => updateDay({ [key]: value })} />,
                )}</View>
              </View>)}
              <TextInput style={styles.input} accessibilityLabel="Главное дело" placeholder="Одно главное дело" value={day.priority ?? ''}
                onChangeText={priority => updateDay({ priority })} />
            </Card>
            {plan}
          </View>
          <View style={styles.column}>
            <Card title="Фокус">
              <Text style={styles.headline}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Text>
              <Text style={styles.muted}>{focusMinutes} мин за неделю</Text>
              <Button label={data.timer === null ? 'Начать 25 минут' : 'Сбросить'} active
                onPress={() => setData(current => ({ ...current, timer: current.timer === null ? Date.now() + 1500000 : null }))} />
            </Card>
            <Card title="Привычки сегодня">
              {!data.habits.length && <Button label="Добавить привычку" onPress={() => setTab('Привычки')} />}
              {data.habits.map(habit => <Button key={habit.id} label={(habit.dates.includes(today) ? '✓ ' : '') + habit.title}
                active={habit.dates.includes(today)} onPress={() => toggleHabit(habit.id)} />)}
            </Card>
            <Card title="Итог дня">
              <TextInput multiline style={[styles.input, styles.multiline]} accessibilityLabel="Итог дня"
                placeholder="Что получилось? Что перенести?" value={day.reflection ?? ''}
                onChangeText={reflection => updateDay({ reflection })} />
              <Button label={day.closed ? 'День закрыт · +5' : 'Закрыть день · +5'} active disabled={day.closed}
                onPress={() => updateDay({ closed: true })} />
            </Card>
          </View>
        </View>
      </>}
      {ready && tab === 'Неделя' && <>
        <Card title="Неделя">
          <View style={styles.row}>
            <Button label="←" onPress={() => { setSelected(shift(selected, -7)); clearTaskForm(); }} />
            <Button label="Текущая неделя" onPress={() => { setSelected(today); clearTaskForm(); }} />
            <Button label="→" onPress={() => { setSelected(shift(selected, 7)); clearTaskForm(); }} />
          </View>
          <View style={styles.row}>{weekdays.map(key => <Button key={key}
            label={new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(key + 'T12:00:00'))}
            active={key === selected} onPress={() => { setSelected(key); clearTaskForm(); }} />)}</View>
        </Card>
        {plan}
      </>}
      {ready && tab === 'Привычки' && <Card title="Привычки">
        <TextInput style={styles.input} accessibilityLabel="Новая привычка" placeholder="Новая привычка" value={habitTitle} onChangeText={setHabitTitle} />
        <Button label="Добавить" active disabled={!habitTitle.trim()} onPress={() => {
          const habit = { id: id(), title: habitTitle.trim(), dates: [] };
          setData(current => ({ ...current, habits: [...current.habits, habit] }));
          setHabitTitle('');
        }} />
        {data.habits.map(habit => <View key={habit.id} style={styles.group}>
          <Text style={styles.heading}>{habit.title}</Text>
          <Text style={styles.muted}>Серия · {streak(habit.dates, today)} дн.</Text>
          <View style={styles.row}>{Array.from({ length: monthDays }, (_, index) => {
            const key = today.slice(0, 7) + '-' + String(index + 1).padStart(2, '0');
            return <View key={key} style={[styles.cell, habit.dates.includes(key) && styles.checkedCell]}><Text>{index + 1}</Text></View>;
          })}</View>
          <Button label={habit.dates.includes(today) ? 'Снять отметку за сегодня' : 'Отметить сегодня'}
            active={habit.dates.includes(today)} onPress={() => toggleHabit(habit.id)} />
        </View>)}
      </Card>}
      {ready && tab === 'Награды' && <>
        <Card title={`Награды · ${points} баллов`}>
          <TextInput style={styles.input} accessibilityLabel="Название награды" placeholder="Например, кофе в любимой кофейне" value={rewardTitle} onChangeText={setRewardTitle} />
          <TextInput style={styles.input} accessibilityLabel="Цена награды" placeholder="Цена в баллах" keyboardType="number-pad" value={cost} onChangeText={setCost} />
          <Button label="Добавить награду" active disabled={!rewardTitle.trim() || !/^[1-9]\d{0,5}$/.test(cost)} onPress={() => {
            const reward = { id: id(), title: rewardTitle.trim(), cost: Number(cost), redeemed: false };
            setData(current => ({ ...current, rewards: [...current.rewards, reward] }));
            setRewardTitle('');
            setCost('');
          }} />
          {data.rewards.map(reward => <View key={reward.id} style={styles.row}>
            <Text style={styles.taskTitle}>{reward.title} · {reward.cost}</Text>
            <Button label={reward.redeemed ? 'Получена' : 'Получить'} disabled={reward.redeemed || points < reward.cost} onPress={() => redeem(reward.id)} />
          </View>)}
        </Card>
        <Card title="Резервная копия">
          <Text style={styles.muted}>Скопируй JSON или вставь копию с другого устройства.</Text>
          <TextInput multiline style={[styles.input, styles.multiline]} accessibilityLabel="JSON дневника"
            value={backup} onChangeText={value => { setBackup(value); setRestore(null); }} />
          <View style={styles.row}>
            <Button label="Показать JSON" onPress={() => { setBackup(JSON.stringify(data, null, 2)); setRestore(null); }} />
            <Button label="Проверить копию" disabled={!backup.trim()} onPress={() => {
              try {
                setRestore(decode(backup));
                setError('');
              } catch {
                setRestore(null);
                setError('Не удалось прочитать копию. Проверь JSON дневника.');
              }
            }} />
          </View>
          {restore && <Button label="Заменить записи этой копией" active onPress={() => { setData(restore); setRestore(null); setBackup(''); }} />}
        </Card>
      </>}
    </ScrollView>
    {!wide && navigation}
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><DiaryScreen /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#E3E7DE' },
  content: { width: '100%', maxWidth: 1140, alignSelf: 'center', padding: 20, gap: 14 },
  nav: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 5, padding: 8, backgroundColor: '#F7F8F2' },
  brand: { fontWeight: '800', color: '#1F3A12', fontSize: 21 },
  hero: { backgroundColor: '#EAD8ED', borderRadius: 28, padding: 24, gap: 8 },
  headline: { fontSize: 34, fontWeight: '800', color: '#243321' },
  heading: { fontSize: 21, fontWeight: '800', color: '#243321' },
  muted: { color: '#435442', fontSize: 15 },
  track: { height: 38, position: 'relative', justifyContent: 'center', backgroundColor: '#F6EDF7', borderRadius: 20 },
  cat: { position: 'absolute', fontSize: 24, marginLeft: 4 },
  yarn: { position: 'absolute', right: 5, fontSize: 21 },
  columns: { gap: 14 },
  wideColumns: { flexDirection: 'row' },
  column: { flex: 1, gap: 14, minWidth: 0 },
  card: { borderRadius: 28, backgroundColor: '#FFFFFF', padding: 20, gap: 12 },
  group: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  task: { gap: 5, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#E3E7DE' },
  taskTitle: { flex: 1, minWidth: 90, color: '#243321', fontSize: 16 },
  crossed: { textDecorationLine: 'line-through', color: '#546151' },
  input: { paddingHorizontal: 13, paddingVertical: 10, minHeight: 44, backgroundColor: '#F4F5F0', borderRadius: 13, color: '#243321' },
  time: { width: 85 },
  multiline: { minHeight: 95, textAlignVertical: 'top' },
  button: { minHeight: 42, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 11, borderRadius: 14, backgroundColor: '#EDF1E7' },
  active: { backgroundColor: '#1F3A12' },
  buttonLabel: { color: '#263821', fontWeight: '700' },
  activeLabel: { color: 'white' },
  disabled: { opacity: 0.55 },
  cell: { width: 31, height: 32, borderRadius: 8, backgroundColor: '#EEF0EB', alignItems: 'center', justifyContent: 'center' },
  checkedCell: { backgroundColor: '#B6D98C' },
  error: { color: '#922C33' },
});
