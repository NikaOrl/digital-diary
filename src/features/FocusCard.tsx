import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type FocusCategory,
  focusLabels,
  taskCompletion,
  taskTimerMinutes,
} from '../../diary';
import {
  focusEntryTitles,
  focusTaskChoices,
  hasFocusTarget,
} from '../data/focusHistory';
import { focusReference } from '../data/focusReference';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import { Button } from '../ui/components';
import { DashboardCard } from '../ui/DashboardCard';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { FocusHistory } from './FocusHistory';
import { FocusProgress } from './FocusProgress';
import { type FocusTarget, FocusTargetDialog } from './FocusTargetDialog';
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
  const [target, setTarget] = useState<FocusTarget>();
  const [chooseTarget, setChooseTarget] = useState(false);
  const [manual, setManual] = useState(false);
  const [history, setHistory] = useState(false);
  const shared = household?.tasks ?? [];
  const timedTasks = preferred
    ? []
    : focusTaskChoices(data, today, shared, household?.session?.ownerId);
  const taskId = target && 'taskId' in target ? target.taskId : undefined;
  const selected = timedTasks.find(
    (item) =>
      item.id === taskId ||
      (taskId && focusReference(item.id, item) === taskId),
  );
  const language =
    target && 'language' in target
      ? target.language
      : !target &&
          (data.focusCategory === 'dutch' || data.focusCategory === 'english')
        ? data.focusCategory
        : undefined;
  const canChoose = !preferred && !running && !paused;
  const category =
    running || paused
      ? (data.focusCategory ?? 'personal')
      : selected
        ? selected.source?.kind === 'content'
          ? 'content'
          : 'personal'
        : (preferred ?? language);
  const task =
    running || paused
      ? (data.tasks.find((item) => item.id === data.timerTaskId) ??
        timedTasks.find((item) => item.id === data.timerTaskId))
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
  const completion = selected && taskCompletion(selected);
  const outstanding =
    selected && completion?.kind === 'focus'
      ? completion.minutes - taskTimerMinutes(data, selected.id, today)
      : undefined;
  const sessionMinutes =
    completion?.kind === 'focus'
      ? outstanding && outstanding > 0
        ? outstanding
        : completion.minutes
      : minutes;
  const remaining = running
    ? Math.max(0, (data.timer ?? now) - now)
    : paused
      ? (data.timerRemaining ?? 0)
      : sessionMinutes * 60000;
  const seconds = Math.ceil(remaining / 1000);
  function toggle() {
    const at = Date.now();
    setData((current) => {
      if (current.timer !== null) {
        if (current.timer <= at) return current;
        return { ...current, timer: null, timerRemaining: current.timer - at };
      }
      const duration = current.timerRemaining;
      if (!duration && !category) return current;
      return {
        ...current,
        timer: at + (duration || sessionMinutes * 60000),
        timerRemaining: undefined,
        timerMinutes: duration ? (current.timerMinutes ?? 25) : sessionMinutes,
        focusCategory: category,
        timerTaskId: duration ? current.timerTaskId : selected?.id,
        timerDate: duration ? current.timerDate : today,
      };
    });
  }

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
                  disabled={!category}
                  onPress={toggle}
                />
                {(running || paused) && (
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
                )}
              </View>
              <Button
                label="Внести время"
                style={[local.control, local.secondary]}
                labelStyle={local.secondaryLabel}
                disabled={!category}
                onPress={() => setManual(true)}
              />
            </View>
          </View>
        </View>
      </DashboardCard>
      {chooseTarget && (
        <FocusTargetDialog
          tasks={timedTasks}
          selected={
            selected
              ? { taskId: selected.id }
              : language
                ? { language }
                : undefined
          }
          onSelect={(next) => {
            if ('taskId' in next) {
              const item = timedTasks.find((task) => task.id === next.taskId);
              setTarget({ taskId: focusReference(next.taskId, item) });
            } else setTarget(next);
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
    minHeight: 38,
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
    minHeight: 38,
    alignSelf: 'stretch',
    paddingHorizontal: 5,
    borderRadius: 9,
  },
  runButton: { flex: 1 },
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
  secondaryLabel: { color: '#F4F7EF' },
});
