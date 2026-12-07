import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  type Diary,
  focusCategories,
  type FocusCategory,
  focusLabels,
  startOfWeek,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';
import { ManualTime } from './ManualTime';

export function FocusCard({
  data,
  setData,
  now,
  today,
  minutes = 25,
  preferred,
}: {
  data: Diary;
  setData: UpdateDiary;
  now: number;
  today: string;
  minutes?: 20 | 25;
  preferred?: FocusCategory;
}) {
  const running = data.timer !== null;
  const paused = !running && (data.timerRemaining ?? 0) > 0;
  const [manual, setManual] = useState(false);
  const [chooseCategory, setChooseCategory] = useState(false);
  const canChoose = !preferred && !running && !paused;
  const category =
    (running || paused
      ? data.focusCategory
      : (preferred ?? data.focusCategory)) ?? 'personal';
  const task = data.tasks.find((item) => item.id === data.timerTaskId);
  const remaining = running
    ? Math.max(0, (data.timer ?? now) - now)
    : paused
      ? (data.timerRemaining ?? 0)
      : minutes * 60000;
  const seconds = Math.ceil(remaining / 1000);
  const weekStart = startOfWeek(today);
  const focusMinutes = Object.entries(data.focus).reduce(
    (total, [key, recorded]) =>
      key >= weekStart && key <= today ? total + recorded : total,
    0,
  );

  function toggle() {
    const at = Date.now();
    setData((current) => {
      if (current.timer !== null) {
        if (current.timer <= at) return current;
        return { ...current, timer: null, timerRemaining: current.timer - at };
      }
      const duration = current.timerRemaining;
      return {
        ...current,
        timer: at + (duration || minutes * 60000),
        timerRemaining: undefined,
        timerMinutes: duration ? (current.timerMinutes ?? 25) : minutes,
        focusCategory: category,
        timerTaskId: duration ? current.timerTaskId : undefined,
      };
    });
  }

  return (
    <>
      <View style={styles.focusCard}>
        <View style={styles.focusTop}>
          <Text
            accessibilityRole="header"
            style={[styles.heading, styles.focusTitle]}
          >
            Таймер фокуса
          </Text>
          {canChoose ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Выбрать категорию фокуса"
              accessibilityState={{ expanded: chooseCategory }}
              style={[styles.button, styles.focusCategory]}
              onPress={() => setChooseCategory(!chooseCategory)}
            >
              <Text style={styles.focusCaption}>{focusLabels[category]} ⌄</Text>
            </Pressable>
          ) : (
            <Text style={styles.focusCaption}>{focusLabels[category]}</Text>
          )}
        </View>
        {canChoose && chooseCategory && (
          <View style={styles.focusActions}>
            {focusCategories.slice(0, 4).map((item) => (
              <Button
                key={item}
                label={focusLabels[item]}
                accessibilityLabel={`Категория фокуса — ${focusLabels[item]}`}
                active={category === item}
                onPress={() => {
                  setData((current) => ({ ...current, focusCategory: item }));
                  setChooseCategory(false);
                }}
              />
            ))}
          </View>
        )}
        <View style={styles.focusDial}>
          <Text style={styles.focusDigits}>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </Text>
          <Text style={[styles.smallLabel, styles.focusCaption]}>
            {running ? 'В ФОКУСЕ' : paused ? 'ПАУЗА' : 'МИНУТЫ'}
          </Text>
        </View>
        <Text style={[styles.smallLabel, styles.focusCaption]}>
          {task ? task.title : `${focusMinutes} мин за неделю`}
        </Text>
        <View style={styles.focusActions}>
          <Button
            label={
              running
                ? 'Пауза'
                : paused
                  ? 'Продолжить'
                  : `Начать ${minutes} минут`
            }
            style={styles.compactButton}
            onPress={toggle}
          />
          {(running || paused) && (
            <Button
              label="Сбросить"
              onPress={() =>
                setData((current) => ({
                  ...current,
                  timer: null,
                  timerRemaining: undefined,
                  timerTaskId: undefined,
                }))
              }
            />
          )}
          <Button
            label="Внести время"
            style={styles.compactButton}
            onPress={() => setManual(!manual)}
          />
        </View>
      </View>
      {manual && (
        <ManualTime
          today={today}
          category={category}
          task={task}
          setData={setData}
          close={() => setManual(false)}
        />
      )}
    </>
  );
}
