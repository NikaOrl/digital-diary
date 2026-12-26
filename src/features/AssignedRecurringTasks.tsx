import { useState } from 'react';
import { Text } from 'react-native';

import type { Diary, RecurringTask } from '../../diary';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import {
  addAvailableRecurringToDay,
  dayPlanLimit,
  tasksForDay,
} from '../planning/dayPlan';
import { recurringDueDate } from '../planning/recurrence';
import {
  markRecurringPlanTask,
  recurringPlacementId,
} from '../planning/recurringPlan';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { TaskRow } from '../ui/TaskRow';
import { planFullMessage } from './today/planMessages';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
});

export function AssignedRecurringTasks({
  tasks,
  data,
  setData,
  session,
  today,
  refresh,
}: {
  data: Diary;
  setData: UpdateDiary;
  tasks: (RecurringTask & { ownerId: string })[];
  session: CloudSession;
  today: string;
  refresh: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function toggle(task: (typeof tasks)[number], waiting: boolean) {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      if (
        !(await session.checkAssignedRecurringTask(
          task,
          waiting ? undefined : today,
        ))
      )
        setError(true);
      else
        setData((current) =>
          markRecurringPlanTask(
            current,
            recurringPlacementId(task.id, today, task.ownerId),
            today,
            !waiting,
          ),
        );
      await refresh();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  const full = tasksForDay(data, today).length >= dayPlanLimit(data, today);

  return (
    <Card title="Назначено мне">
      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          Не удалось сохранить отметку.
        </Text>
      )}
      {tasks.map((task) => {
        const next = recurringDueDate(data, task);
        const waiting = !!next && next > today;
        const id = recurringPlacementId(task.id, today, task.ownerId);
        const canAdd =
          !waiting &&
          data.days[today]?.planGenerated &&
          !data.tasks.some((entry) => entry.id === id);

        return (
          <TaskRow
            key={`${task.ownerId}:${task.id}`}
            title={task.title}
            description={task.description}
            checked={waiting}
            strikeThrough={false}
            detail={
              waiting
                ? `Снова ${dateFormat.format(new Date(`${next}T12:00:00`))}`
                : 'К выполнению'
            }
            onToggle={() => void toggle(task, waiting)}
            extraAction={
              canAdd && (
                <Button
                  label="В сегодня"
                  disabled={full}
                  onPress={() =>
                    setData((current) =>
                      addAvailableRecurringToDay(
                        current,
                        id,
                        today,
                        session.ownerId,
                        tasks,
                      ),
                    )
                  }
                />
              )
            }
          />
        );
      })}
      {full && <Text style={styles.muted}>{planFullMessage}</Text>}
    </Card>
  );
}
