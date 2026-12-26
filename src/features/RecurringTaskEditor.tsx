import { useState } from 'react';

import { id, maxRecurrenceInterval, type RecurringTask } from '../../diary';
import type { HouseholdMember } from '../data/household';
import { createInboxTask } from '../planning/dayPlan';
import { EditorDialog } from '../ui/EditorDialog';
import { RecurrenceFields } from './RecurrenceFields';
import { TaskAssigneePicker } from './TaskAssigneePicker';
import { TaskForm } from './TaskForm';

export function RecurringTaskEditor({
  task,
  listId,
  today,
  members,
  onSave,
  onClose,
}: {
  task?: RecurringTask;
  listId: string;
  today: string;
  members: HouseholdMember[];
  onSave: (task: RecurringTask) => void;
  onClose: () => void;
}) {
  const [assignee, setAssignee] = useState(task?.assigneeId ?? 'unassigned');
  const [count, setCount] = useState(String(task?.interval ?? 1));
  const [unit, setUnit] = useState(task?.unit ?? 'months');
  const interval = Number(count);
  const canSave = interval >= 1 && interval <= maxRecurrenceInterval;

  return (
    <EditorDialog
      journal
      title={task ? 'Редактировать дело' : 'Новое повторяющееся дело'}
      onClose={onClose}
    >
      {!!members.length && (
        <TaskAssigneePicker
          members={members}
          value={assignee}
          onChange={setAssignee}
        />
      )}
      <TaskForm
        today={today}
        task={
          task && {
            ...createInboxTask(task.title, today, undefined, task.id),
            description: task.description,
          }
        }
        disabled={!canSave}
        hideSchedule
        onCancel={onClose}
        onSave={(title, _schedule, _minutes, _active, description) =>
          onSave({
            id: task?.id ?? id(),
            listId,
            title,
            description,
            interval,
            unit,
            assigneeId: assignee === 'unassigned' ? undefined : assignee,
            completedOn: task?.completedOn,
          })
        }
        extraFields={
          <RecurrenceFields
            count={count}
            unit={unit}
            onCount={setCount}
            onUnit={setUnit}
          />
        }
      />
    </EditorDialog>
  );
}
