import { useState } from 'react';
import { Text, View } from 'react-native';
import { focusCategories, startOfWeek, type Diary, type FocusCategory } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { ManualTime } from './ManualTime';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';

export function FocusCard({ data, setData, now, today, minutes = 25, preferred }: {
  data: Diary; setData: UpdateDiary; now: number; today: string; minutes?: 20 | 25; preferred?: FocusCategory;
}) {
  const running = data.timer !== null;
  const paused = !running && (data.timerRemaining ?? 0) > 0;
  const [manual, setManual] = useState(false);
  const category = (running || paused ? data.focusCategory : preferred ?? data.focusCategory) ?? 'Личное';
  const task = data.tasks.find(item => item.id === data.timerTaskId);
  const remaining = running ? Math.max(0, (data.timer ?? now) - now)
    : paused ? data.timerRemaining ?? 0 : minutes * 60000;
  const seconds = Math.ceil(remaining / 1000);
  const weekStart = startOfWeek(today);
  const focusMinutes = Object.entries(data.focus).reduce((total, [key, recorded]) =>
    key >= weekStart && key <= today ? total + recorded : total, 0);

  function toggle() {
    const at = Date.now();
    setData(current => {
      if (current.timer !== null) {
        if (current.timer <= at) return current;
        return { ...current, timer: null, timerRemaining: current.timer - at };
      }
      const duration = current.timerRemaining;
      return {
        ...current,
        timer: at + (duration || minutes * 60000),
        timerRemaining: undefined,
        timerMinutes: duration ? current.timerMinutes ?? 25 : minutes,
        focusCategory: category, timerTaskId: duration ? current.timerTaskId : undefined,
      };
    });
  }

  return <><View style={styles.focusCard}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.heading, styles.focusTitle]}>Таймер фокуса</Text>
      {(running || paused) && <Text style={[styles.muted, styles.focusCaption]}>{category}</Text>}
    </View>
    {!preferred && !running && !paused && <View style={styles.focusActions}>
      {focusCategories.slice(0, 4).map(item => <Button key={item} label={item}
        accessibilityLabel={`Категория фокуса — ${item}`} active={category === item}
        onPress={() => setData(current => ({ ...current, focusCategory: item }))} />)}
    </View>}
    <View style={styles.focusDial}>
      <Text style={styles.focusDigits}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Text>
    </View>
    <Text style={[styles.muted, styles.focusCaption]}>{task ? task.title : `${focusMinutes} мин за неделю`}</Text>
    <View style={styles.focusActions}>
      <Button label={running ? 'Пауза' : paused ? 'Продолжить' : `Начать ${minutes} минут`} onPress={toggle} />
      {(running || paused) && <Button label="Сбросить" onPress={() => setData(current => ({
        ...current, timer: null, timerRemaining: undefined, timerTaskId: undefined,
      }))} />}
      <Button label="Внести время" onPress={() => setManual(!manual)} />
    </View>
  </View>{manual && <ManualTime today={today} category={category} task={task} setData={setData} close={() => setManual(false)} />}</>;
}
