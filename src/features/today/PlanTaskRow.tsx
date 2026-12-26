import { StyleSheet } from 'react-native';

import { type Task, taskCompletion } from '../../../diary';
import { recurringPlacement } from '../../planning/recurringPlan';
import { Button } from '../../ui/components';
import { journalPalette } from '../../ui/journalPalette';
import { TaskRow, TaskRowBadge } from '../../ui/TaskRow';
import { TaskKindBadge } from '../TaskKindBadge';

export function PlanTaskRow({
  task,
  done,
  main,
  minutes,
  details,
  timerBusy,
  onToggle,
  onTimer,
  onActions,
}: {
  task: Task;
  done: boolean;
  main: boolean;
  minutes: number;
  details: string;
  timerBusy: boolean;
  onToggle: () => void;
  onTimer: () => void;
  onActions: () => void;
}) {
  const completion = taskCompletion(task);
  const content = task.source?.kind === 'content';
  const timed = completion.kind === 'focus';
  const description = timed
    ? done
      ? 'Готово на сегодня'
      : `${minutes} из ${completion.minutes} мин`
    : details;
  return (
    <TaskRow
      title={task.title}
      description={task.description}
      checked={done}
      checkLabel={(done ? 'Снять отметку: ' : 'Выполнить: ') + task.title}
      onToggle={timed ? undefined : onToggle}
      highlighted={main}
      style={content && local.content}
      detail={description}
      badge={
        <>
          {main && <TaskRowBadge label="Главное" tone="lavender" />}
          {content ? (
            <TaskRowBadge label="Контент" tone="mint" />
          ) : (
            <TaskKindBadge
              kind={recurringPlacement(task.id) ? 'recurring' : completion.kind}
            />
          )}
        </>
      }
      extraAction={
        timed &&
        !done && (
          <Button
            label="Таймер"
            accessibilityLabel={`Таймер — ${task.title}`}
            style={local.timer}
            labelStyle={local.timerLabel}
            disabled={timerBusy}
            onPress={onTimer}
          />
        )
      }
      onActions={task.transferredTo ? undefined : onActions}
    />
  );
}

const local = StyleSheet.create({
  content: {
    backgroundColor: journalPalette.goldWash,
    borderColor: journalPalette.goldBorder,
  },
  timer: {
    alignSelf: 'center',
    backgroundColor: '#36542D',
    paddingHorizontal: 9,
    borderRadius: 10,
  },
  timerLabel: { color: '#FFFDF6', fontSize: 13, textAlign: 'center' },
});
