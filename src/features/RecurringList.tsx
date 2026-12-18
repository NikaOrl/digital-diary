import { useContext, useState } from 'react';
import { Text } from 'react-native';

import { type Diary, type DiaryList, type RecurringTask } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  addAvailableRecurringToDay,
  dayPlanLimit,
  tasksForDay,
} from '../planning/dayPlan';
import { nextOccurrence } from '../planning/recurrence';
import {
  markRecurringPlanTask,
  recurringPlacementId,
  recurringPlanCandidates,
} from '../planning/recurringPlan';
import { listMoveTargets, moveListItem } from '../planning/taskLists';
import { Card } from '../ui/components';
import { ItemActionsDialog } from '../ui/ItemActionsDialog';
import { styles } from '../ui/styles';
import { TaskRow, TaskRowBadge } from '../ui/TaskRow';
import { MoveListItemDialog } from './MoveListItemDialog';
import { RecurringTaskEditor } from './RecurringTaskEditor';
import { TaskListFilters, useAssigneeFilter } from './TaskListFilters';
import { planFullMessage } from './today/planMessages';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const intervalFormats = {
  days: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
  }),
  weeks: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'week',
    unitDisplay: 'long',
  }),
  months: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'month',
    unitDisplay: 'long',
  }),
  years: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'year',
    unitDisplay: 'long',
  }),
};

export function RecurringList({
  data,
  list,
  setData,
  today,
  creating,
  onCloseCreate,
}: {
  data: Diary;
  list: Extract<DiaryList, { kind: 'recurring' }>;
  setData: UpdateDiary;
  today: string;
  creating: boolean;
  onCloseCreate: () => void;
}) {
  const household = useContext(Household);
  const members = [...(household?.members ?? [])].sort((a, b) =>
    a.owner_id.localeCompare(b.owner_id),
  );
  const [dialog, setDialog] = useState<{
    kind: 'edit' | 'actions' | 'move' | 'delete';
    id: string;
  }>();
  const assigneeFilter = useAssigneeFilter(household?.session?.ownerId);
  const [showWaiting, setShowWaiting] = useState(false);
  const items = (data.recurringTasks ?? [])
    .filter((task) => task.listId === list.id)
    .map((task) => ({ task, next: nextOccurrence(task) }))
    .sort((first, second) =>
      (first.next ?? '').localeCompare(second.next ?? ''),
    );
  const visible = items.filter(
    ({ task, next }) =>
      Boolean(next && next > today) === showWaiting &&
      (!members.length ||
        assigneeFilter.selected.includes(task.assigneeId ?? 'unassigned')),
  );
  const selected =
    dialog && 'id' in dialog
      ? items.find(({ task }) => task.id === dialog.id)?.task
      : undefined;
  const close = () => {
    setDialog(undefined);
    onCloseCreate();
  };

  function save(task: RecurringTask) {
    setData((current) => {
      const tasks = current.recurringTasks ?? [];
      return {
        ...current,
        recurringTasks: tasks.some((entry) => entry.id === task.id)
          ? tasks.map((entry) =>
              entry.id === task.id
                ? {
                    ...entry,
                    title: task.title,
                    interval: task.interval,
                    unit: task.unit,
                    assigneeId: task.assigneeId,
                  }
                : entry,
            )
          : [...tasks, task],
      };
    });
    if (creating) setShowWaiting(false);
    close();
  }

  const full = tasksForDay(data, today).length >= dayPlanLimit(data, today);
  const candidate =
    selected &&
    recurringPlanCandidates(
      data,
      today,
      household?.session?.ownerId,
      [],
      household?.recurringClaims,
    ).find((task) => task.id === recurringPlacementId(selected.id, today));

  function toggleTask(taskId: string) {
    setData((current) => ({
      ...markRecurringPlanTask(
        current,
        recurringPlacementId(taskId, today),
        today,
        !showWaiting,
      ),
      recurringTasks: current.recurringTasks?.map((entry) => {
        if (entry.id !== taskId) return entry;
        const next = nextOccurrence(entry);
        if (Boolean(next && next > today) !== showWaiting) return entry;
        return { ...entry, completedOn: showWaiting ? undefined : today };
      }),
    }));
  }

  return (
    <Card title={list.title}>
      <TaskListFilters
        labels={['К выполнению', 'Ожидают повтора']}
        secondary={showWaiting}
        onChange={setShowWaiting}
        members={members}
        filter={assigneeFilter}
      />
      {!visible.length && (
        <Text style={styles.muted}>
          {showWaiting
            ? 'Пока нет дел, ожидающих повтора.'
            : 'Пока нет дел к выполнению.'}
        </Text>
      )}
      {visible.map(({ task, next }) => {
        const index = members.findIndex(
          (member) => member.owner_id === task.assigneeId,
        );
        const assignee = members[index];
        const claimed = household?.recurringClaims.find(
          (entry) =>
            entry.task_id === task.id &&
            entry.owner_id !== household.session?.ownerId,
        );
        const plannedByOther = members.find(
          (member) => member.owner_id === claimed?.owner_id,
        );
        const interval = intervalFormats[task.unit].format(task.interval);
        const timing = next
          ? `${showWaiting ? 'Снова' : 'К выполнению с'} ${dateFormat.format(new Date(`${next}T12:00:00`))}`
          : undefined;
        return (
          <TaskRow
            key={task.id}
            title={task.title}
            checked={showWaiting}
            reserved={Boolean(plannedByOther) && !showWaiting}
            strikeThrough={false}
            badge={
              members.length > 0 && (
                <>
                  {plannedByOther && !showWaiting && (
                    <TaskRowBadge
                      label={`▦ В плане · ${plannedByOther.display_name}`}
                    />
                  )}
                  <TaskRowBadge
                    label={assignee?.display_name ?? 'Без исполнителя'}
                    tone={
                      assignee
                        ? index % 2 === 0
                          ? 'lavender'
                          : 'mint'
                        : 'neutral'
                    }
                    accessibilityLabel={`Исполнитель: ${assignee?.display_name ?? 'без исполнителя'}`}
                  />
                </>
              )
            }
            detail={[`Интервал: ${interval}`, timing]
              .filter(Boolean)
              .join(' · ')}
            onToggle={() => toggleTask(task.id)}
            onEdit={() => setDialog({ kind: 'edit', id: task.id })}
            onActions={() => setDialog({ kind: 'actions', id: task.id })}
          />
        );
      })}
      {(creating || (dialog?.kind === 'edit' && selected)) && (
        <RecurringTaskEditor
          key={selected?.id ?? 'new'}
          task={selected}
          listId={list.id}
          members={members}
          onSave={save}
          onClose={close}
        />
      )}
      {selected && dialog?.kind === 'move' && (
        <MoveListItemDialog
          title={selected.title}
          targets={listMoveTargets(data, list)}
          onClose={close}
          onMove={(targetId) => {
            setData((current) =>
              moveListItem(current, selected.id, list, targetId),
            );
            return true;
          }}
        />
      )}
      {selected && dialog?.kind === 'actions' && (
        <ItemActionsDialog
          item={selected.title}
          onClose={close}
          actions={[
            !!candidate &&
              !!data.days[today]?.planGenerated && {
                label: 'Добавить в сегодня',
                tone: 'primary',
                disabled: full,
                hint: full ? planFullMessage : undefined,
                onPress: () => {
                  setData((current) =>
                    addAvailableRecurringToDay(
                      current,
                      candidate.id,
                      today,
                      household?.session?.ownerId,
                    ),
                  );
                  close();
                },
              },
            {
              label: 'Перенести в список',
              onPress: () => setDialog({ kind: 'move', id: selected.id }),
            },
            {
              label: 'Удалить',
              tone: 'danger',
              onPress: () => setDialog({ kind: 'delete', id: selected.id }),
            },
          ]}
        />
      )}
      {selected && dialog?.kind === 'delete' && (
        <ItemActionsDialog
          title="Удалить дело?"
          item={selected.title}
          onClose={close}
          actions={[
            { label: 'Отмена', onPress: close },
            {
              label: 'Удалить',
              tone: 'danger',
              onPress: () => {
                setData((current) => ({
                  ...current,
                  recurringTasks: current.recurringTasks?.filter(
                    (task) => task.id !== selected.id,
                  ),
                }));
                close();
              },
            },
          ]}
        />
      )}
    </Card>
  );
}
