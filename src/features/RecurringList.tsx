import { useContext, useState } from 'react';

import { type Diary, type DiaryList, type RecurringTask } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  addAvailableRecurringToDay,
  dayPlanLimit,
  tasksForDay,
} from '../planning/dayPlan';
import { recurringDueDate } from '../planning/recurrence';
import {
  markRecurringPlanTask,
  recurringPlacementId,
  recurringPlanCandidates,
} from '../planning/recurringPlan';
import {
  isShoppingList,
  listMoveTargets,
  moveListItem,
} from '../planning/taskLists';
import { ItemActionsDialog } from '../ui/ItemActionsDialog';
import { TaskRow } from '../ui/TaskRow';
import { MoveListItemDialog } from './MoveListItemDialog';
import { RecurringTaskEditor } from './RecurringTaskEditor';
import { TaskAssigneeBadge } from './TaskAssigneeBadge';
import { TaskKindBadge } from './TaskKindBadge';
import type { useAssigneeFilter } from './TaskListFilters';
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
  tab,
  assigneeFilter,
}: {
  data: Diary;
  list: DiaryList;
  tab: 'active' | 'scheduled' | 'completed';
  assigneeFilter: ReturnType<typeof useAssigneeFilter>;
  setData: UpdateDiary;
  today: string;
}) {
  const household = useContext(Household);
  const members = [...(household?.members ?? [])].sort((a, b) =>
    a.owner_id.localeCompare(b.owner_id),
  );
  const [dialog, setDialog] = useState<{
    kind: 'edit' | 'actions' | 'move' | 'delete';
    id: string;
  }>();
  const showWaiting = tab === 'scheduled';
  const items = (data.recurringTasks ?? [])
    .filter((task) => task.listId === list.id)
    .map((task) => ({ task, next: recurringDueDate(data, task) }))
    .sort((first, second) =>
      (first.next ?? '').localeCompare(second.next ?? ''),
    );
  const visible = items.filter(
    ({ task, next }) =>
      tab !== 'completed' &&
      Boolean(next && next > today) === showWaiting &&
      (!members.length || assigneeFilter.includes(task.assigneeId)),
  );
  const selected =
    dialog && 'id' in dialog
      ? items.find(({ task }) => task.id === dialog.id)?.task
      : undefined;
  const close = () => {
    setDialog(undefined);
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
                    description: task.description,
                    interval: task.interval,
                    unit: task.unit,
                    assigneeId: task.assigneeId,
                  }
                : entry,
            )
          : [...tasks, task],
      };
    });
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
        const next = recurringDueDate(current, entry);
        if (Boolean(next && next > today) !== showWaiting) return entry;
        return { ...entry, completedOn: showWaiting ? undefined : today };
      }),
    }));
  }

  const planIds = new Set(tasksForDay(data, today).map((task) => task.id));

  return (
    <>
      {visible.map(({ task, next }) => {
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
            description={task.description}
            checked={Boolean(showWaiting && task.completedOn)}
            reservedBy={!showWaiting ? plannedByOther?.display_name : undefined}
            plannedToday={planIds.has(recurringPlacementId(task.id, today))}
            strikeThrough={false}
            badge={
              <>
                <TaskKindBadge kind="recurring" />
                {members.length > 0 && (
                  <TaskAssigneeBadge
                    members={members}
                    assigneeId={task.assigneeId}
                  />
                )}
              </>
            }
            detail={[`Интервал: ${interval}`, timing]
              .filter(Boolean)
              .join(' · ')}
            onToggle={
              showWaiting && !task.completedOn
                ? undefined
                : () => toggleTask(task.id)
            }
            onEdit={() => setDialog({ kind: 'edit', id: task.id })}
            onActions={() => setDialog({ kind: 'actions', id: task.id })}
          />
        );
      })}
      {dialog?.kind === 'edit' && selected && (
        <RecurringTaskEditor
          key={selected?.id ?? 'new'}
          task={selected}
          listId={list.id}
          today={today}
          members={members}
          onSave={save}
          onClose={close}
        />
      )}
      {selected && dialog?.kind === 'move' && (
        <MoveListItemDialog
          title={selected.title}
          targets={listMoveTargets(data, list).filter(
            (target) => !isShoppingList(data, target),
          )}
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
    </>
  );
}
