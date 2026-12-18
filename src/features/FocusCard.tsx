import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type FocusCategory,
  focusLabels,
  taskCompletion,
  taskTimerMinutes,
} from '../../diary';
import { focusEntryTitles, hasFocusTarget } from '../data/focusHistory';
import { prepareFocusSignal } from '../data/focusSignal';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  focusPlanTasks,
  remainingTaskFocus,
  saveFocusTimer,
} from '../planning/focusPlan';
import { Button } from '../ui/components';
import { DashboardCard } from '../ui/DashboardCard';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { FocusDurationDialog } from './FocusDurationDialog';
import { FocusHistory } from './FocusHistory';
import { FocusProgress } from './FocusProgress';
import { FocusTargetDialog } from './FocusTargetDialog';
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
  const household = useContext(Household);
  const [targetId, setTargetId] = useState<string>();
  const [chooseTarget, setChooseTarget] = useState(false);
  const [manual, setManual] = useState(false);
  const [history, setHistory] = useState(false);
  const [duration, setDuration] = useState<number>();
  const [editDuration, setEditDuration] = useState(false);
  const shared = household?.tasks ?? [];
  const planTasks = preferred ? [] : focusPlanTasks(data, today);
  const selected = planTasks.find((item) => item.id === targetId);
  const idle = !running && !paused;
  const canChoose = idle && planTasks.length > 0;
  const needsTarget = canChoose && !selected;
  const category =
    running || paused
      ? (data.focusCategory ?? 'personal')
      : selected
        ? selected.source?.kind === 'content'
          ? 'content'
          : 'personal'
        : preferred;
  const task =
    running || paused
      ? data.tasks.find((item) => item.id === data.timerTaskId)
      : selected;
  const label =
    task?.title ??
    (category && category !== 'personal' && category !== 'content'
      ? focusLabels[category]
      : undefined);
  const titleForEntry = focusEntryTitles(data, shared);
  const visibleEntries = (data.focusLog ?? []).filter(hasFocusTarget);
  const todayEntries = (data.focusLog ?? []).filter(
    (entry) => entry.date === today,
  );
  const targetRemaining = selected
    ? remainingTaskFocus(data, selected, today)
    : 0;
  const maxMinutes = targetRemaining || 1440;
  const sessionMinutes = Math.min(
    duration ?? (targetRemaining || minutes),
    maxMinutes,
  );
  const progress = planTasks.reduce(
    (result, item) => {
      const goal = taskCompletion(item);
      if (goal.kind === 'focus') {
        result.goal += goal.minutes;
        result.done += Math.min(
          goal.minutes,
          taskTimerMinutes(data, item.id, today),
        );
      }
      return result;
    },
    { goal: 0, done: 0 },
  );
  const completed = new Set(
    planTasks
      .filter((item) => remainingTaskFocus(data, item, today) === 0)
      .map((item) => item.id),
  );
  const remaining = running
    ? Math.max(0, (data.timer ?? now) - now)
    : paused
      ? (data.timerRemaining ?? 0)
      : sessionMinutes * 60000;
  const seconds = Math.ceil(remaining / 1000);
  const elapsedMinutes = Math.max(
    0,
    Math.floor(((data.timerMinutes ?? 25) * 60000 - remaining) / 60000),
  );
  const recordsTime = Boolean(category && (category !== 'personal' || task));

  function toggle() {
    prepareFocusSignal();
    const at = Date.now();
    setData((current) => {
      if (current.timer !== null) {
        if (current.timer <= at) return current;
        return { ...current, timer: null, timerRemaining: current.timer - at };
      }
      const duration = current.timerRemaining;
      if (!duration && needsTarget) return current;
      if (!duration && selected) {
        const currentTask = focusPlanTasks(current, today).find(
          (item) => item.id === selected.id,
        );
        if (!currentTask) return current;
        const left = remainingTaskFocus(current, currentTask, today);
        if (left && sessionMinutes > left) return current;
      }
      return {
        ...current,
        timer: at + (duration || sessionMinutes * 60000),
        timerRemaining: undefined,
        timerMinutes: duration ? (current.timerMinutes ?? 25) : sessionMinutes,
        focusCategory: category ?? 'personal',
        timerTaskId: duration ? current.timerTaskId : selected?.id,
        timerDate: duration ? current.timerDate : today,
      };
    });
  }

  const sessionControl = idle ? (
    <Button
      label={`${sessionMinutes} мин`}
      accessibilityLabel="Задать длительность таймера"
      style={[local.control, local.runButton, local.secondary]}
      labelStyle={local.secondaryLabel}
      onPress={() => setEditDuration(true)}
    />
  ) : (
    <Button
      label="Сбросить"
      style={[local.control, local.runButton, local.secondary]}
      labelStyle={local.secondaryLabel}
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
  );

  return (
    <>
      <DashboardCard
        title="Таймер фокуса"
        accessory={
          canChoose ? (
            <TouchPressable
              accessibilityRole="button"
              accessibilityLabel="Выбрать цель фокуса"
              accessibilityState={{ expanded: chooseTarget }}
              style={[styles.button, local.category]}
              onPress={() => setChooseTarget(true)}
            >
              <Text
                numberOfLines={1}
                style={[styles.buttonLabel, local.targetLabel]}
              >
                {label ?? 'Выбрать цель'}
              </Text>
              <View accessible={false} style={local.chevron} />
            </TouchPressable>
          ) : label ? (
            <Text style={styles.smallLabel}>{label}</Text>
          ) : undefined
        }
      >
        <FocusProgress
          focus={data.focus}
          log={visibleEntries}
          today={today}
          titleForEntry={titleForEntry}
          goal={preferred ? undefined : progress.goal}
          currentMinutes={preferred ? undefined : progress.done}
        />
        {todayEntries.length > 0 && !preferred && (
          <Button label="Записи за сегодня" onPress={() => setHistory(true)} />
        )}
        <View style={[styles.focusCard, local.timer]}>
          <View style={local.timerRow}>
            <View style={[styles.focusDial, local.dial]}>
              <Text style={[styles.focusDigits, local.digits]}>
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, '0')}
              </Text>
              <Text style={[styles.smallLabel, styles.focusCaption]}>
                {running ? 'В ФОКУСЕ' : paused ? 'ПАУЗА' : 'МИНУТЫ'}
              </Text>
            </View>
            <View style={local.controls}>
              <View style={local.runActions}>
                <Button
                  label={running ? 'Пауза' : paused ? 'Продолжить' : 'Начать'}
                  style={[local.control, local.runButton, local.primary]}
                  labelStyle={local.controlLabel}
                  disabled={needsTarget}
                  onPress={toggle}
                />
                {recordsTime && sessionControl}
              </View>
              {!recordsTime && (
                <View style={local.runActions}>{sessionControl}</View>
              )}
              {recordsTime && (
                <Button
                  label={
                    idle ? 'Внести время' : `Записать ${elapsedMinutes} мин`
                  }
                  accessibilityLabel={
                    idle
                      ? 'Внести время'
                      : `Записать ${elapsedMinutes} мин и завершить`
                  }
                  style={[local.control, local.secondary]}
                  labelStyle={local.secondaryLabel}
                  disabled={
                    !idle &&
                    (elapsedMinutes < 1 || (running && remaining === 0))
                  }
                  onPress={() => {
                    if (idle) {
                      setManual(true);
                      return;
                    }
                    const at = Date.now();
                    setData((current) => {
                      if (
                        current.timer !== data.timer ||
                        current.timerRemaining !== data.timerRemaining
                      )
                        return current;
                      if (current.timer !== null && current.timer <= at)
                        return current;
                      const left =
                        current.timer === null
                          ? (current.timerRemaining ?? 0)
                          : current.timer - at;
                      const logged = Math.floor(
                        ((current.timerMinutes ?? 25) * 60000 - left) / 60000,
                      );
                      return logged >= 1
                        ? saveFocusTimer(current, logged, at)
                        : current;
                    });
                  }}
                />
              )}
            </View>
          </View>
        </View>
      </DashboardCard>
      {editDuration && idle && (
        <FocusDurationDialog
          minutes={sessionMinutes}
          max={maxMinutes}
          close={() => setEditDuration(false)}
          save={(value) => {
            setDuration(value);
            setEditDuration(false);
          }}
        />
      )}
      {chooseTarget && (
        <FocusTargetDialog
          tasks={planTasks}
          selectedId={selected?.id}
          completed={completed}
          onSelect={(next) => {
            setTargetId(next);
            setDuration(undefined);
            setChooseTarget(false);
          }}
          close={() => setChooseTarget(false)}
        />
      )}
      {history && (
        <FocusHistory
          entries={todayEntries}
          title="Сегодня"
          titleForEntry={titleForEntry}
          today={today}
          setData={setData}
          close={() => setHistory(false)}
        />
      )}
      {manual && category && (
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
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    maxWidth: '100%',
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
  targetLabel: { flexShrink: 1 },
  timer: { padding: 10, gap: 7, borderRadius: 13 },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dial: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#304A29' },
  digits: { fontSize: 24, lineHeight: 28 },
  controls: { flex: 1, minWidth: 0, gap: 6 },
  runActions: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  control: {
    height: 44,
    alignSelf: 'stretch',
    paddingHorizontal: 5,
    borderRadius: 9,
  },
  runButton: { flex: 1, minWidth: 0 },
  controlLabel: { fontSize: 13, textAlign: 'center' },
  primary: {
    backgroundColor: '#EDF3DB',
    borderWidth: 1,
    borderColor: '#EDF3DB',
  },
  secondary: {
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#B8C6A971',
  },
  secondaryLabel: { fontSize: 13, textAlign: 'center', color: '#F4F7EF' },
});
