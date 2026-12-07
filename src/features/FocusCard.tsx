import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  focusCategories,
  type FocusCategory,
  focusLabels,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';
import { FocusProgress } from './FocusProgress';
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
        timerDate: duration ? current.timerDate : undefined,
      };
    });
  }

  return (
    <>
      <View style={[styles.card, styles.journalCard, local.frame]}>
        <View style={local.summary}>
          <View style={styles.focusTop}>
            <Text accessibilityRole="header" style={styles.journalHeading}>
              Таймер фокуса
            </Text>
            {canChoose ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Выбрать категорию фокуса"
                accessibilityState={{ expanded: chooseCategory }}
                style={[styles.button, local.category]}
                onPress={() => setChooseCategory(!chooseCategory)}
              >
                <Text style={styles.buttonLabel}>{focusLabels[category]}</Text>
                <View
                  accessible={false}
                  style={[local.chevron, chooseCategory && local.chevronUp]}
                />
              </Pressable>
            ) : (
              <Text style={styles.smallLabel}>{focusLabels[category]}</Text>
            )}
          </View>
          {canChoose && chooseCategory && (
            <View style={styles.row}>
              {focusCategories.slice(0, 4).map((item) => (
                <Button
                  key={item}
                  label={focusLabels[item]}
                  accessibilityLabel={`Категория фокуса — ${focusLabels[item]}`}
                  active={category === item}
                  style={styles.compactButton}
                  onPress={() => {
                    setData((current) => ({ ...current, focusCategory: item }));
                    setChooseCategory(false);
                  }}
                />
              ))}
            </View>
          )}
          <FocusProgress focus={data.focus} log={data.focusLog} today={today} />
        </View>
        <View style={styles.focusCard}>
          <View style={styles.focusDial}>
            <Text style={styles.focusDigits}>
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </Text>
            <Text style={[styles.smallLabel, styles.focusCaption]}>
              {running ? 'В ФОКУСЕ' : paused ? 'ПАУЗА' : 'МИНУТЫ'}
            </Text>
          </View>
          {task && (
            <Text style={[styles.smallLabel, styles.focusCaption]}>
              {task.title}
            </Text>
          )}
          <View style={styles.focusActions}>
            <Button
              label={
                running
                  ? 'Пауза'
                  : paused
                    ? 'Продолжить'
                    : `Начать ${minutes} минут`
              }
              style={local.control}
              onPress={toggle}
            />
            {(running || paused) && (
              <Button
                label="Сбросить"
                style={local.control}
                onPress={() =>
                  setData((current) => ({
                    ...current,
                    timer: null,
                    timerRemaining: undefined,
                    timerTaskId: undefined,
                    timerDate: undefined,
                  }))
                }
              />
            )}
            <Button
              label="Внести время"
              style={local.control}
              onPress={() => setManual(!manual)}
            />
          </View>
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

const local = StyleSheet.create({
  frame: { padding: 0, gap: 0, overflow: 'hidden' },
  summary: { padding: 17, gap: 8 },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    gap: 8,
  },
  chevron: {
    width: 7,
    height: 7,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#36502A',
    marginTop: -3,
    transform: [{ rotate: '45deg' }],
  },
  chevronUp: { marginTop: 3, transform: [{ rotate: '225deg' }] },
  control: { minHeight: 38, alignSelf: 'center' },
});
