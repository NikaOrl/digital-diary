import { type Diary, taskDoneForDay } from '../../../diary';
import type {
  useCalendarMonth,
  useGoogleConnection,
} from '../../data/googleCalendar';
import type { UpdateDiary } from '../../data/types';
import type { useHousehold } from '../../data/useHousehold';
import { createInboxTask, tasksForDay } from '../../planning/dayPlan';
import { focusPlanTasks } from '../../planning/focusPlan';
import { diaryLists } from '../../planning/taskLists';
import {
  type PrepareVoiceAction,
  prepareVoiceChange,
} from '../../planning/voiceActions';
import { uniqueVoiceMatch } from '../../planning/voiceActions';
import { prepareVoiceCalendarAction } from '../../planning/voiceCalendarActions';
import { prepareVoiceNote } from '../../planning/voiceNotes';
import {
  matchSpokenTask,
  prepareVoiceReplacement,
} from '../../planning/voicePlanReplacement';
import {
  isVoiceTaskCommand,
  prepareVoiceTask,
} from '../../planning/voiceTaskActions';

export function prepareDiaryAssistant({
  data,
  today,
  calendar,
  google,
  household,
  setData,
  timerBusy,
  openTimer,
}: {
  data: Diary;
  today: string;
  calendar: ReturnType<typeof useCalendarMonth>;
  google: ReturnType<typeof useGoogleConnection>;
  household: ReturnType<typeof useHousehold>;
  setData: UpdateDiary;
  timerBusy: boolean;
  openTimer: (taskId: string) => void;
}) {
  const day = data.days[today];
  const tasks = day?.planGenerated ? tasksForDay(data, today) : [];
  const context = [
    `План пользователя на ${today}`,
    ...tasks.map(
      (task) =>
        `Дело: ${task.title}${task.id === day?.mainTaskId ? ' (главное)' : ''}${taskDoneForDay(data, task, today) ? ' (выполнено)' : ' (не выполнено)'}`,
    ),
  ]
    .join('\n')
    .slice(0, 3000);
  const prepareAction: PrepareVoiceAction = (action, requestId) => {
    const { type, targets } = action;
    const eventAction = prepareVoiceCalendarAction(
      action,
      calendar.events,
      google,
    );
    if (eventAction) return eventAction;
    if (type === 'replace_task_today')
      return prepareVoiceReplacement({
        targets,
        data,
        today,
        household,
        setData,
      });
    if (isVoiceTaskCommand(type))
      return prepareVoiceTask({
        type,
        targets,
        diary: data,
        today,
        household,
        setData,
      });
    if (type === 'start_timer') {
      const task = uniqueVoiceMatch(focusPlanTasks(data, today), targets[0]);
      if (!task || timerBusy)
        return 'Выбери дело с таймером из сегодняшнего плана и закончи текущий таймер.';
      return {
        description: `Начать фокус · ${task.title}`,
        apply: () => openTimer(task.id),
      };
    }
    if (type === 'pause_timer' || type === 'reset_timer') {
      if (!timerBusy || (type === 'pause_timer' && data.timer === null))
        return 'Сейчас нет запущенного таймера для этого действия.';
      return {
        description:
          type === 'pause_timer'
            ? 'Поставить таймер на паузу'
            : 'Сбросить таймер',
        apply: () =>
          setData((current) => {
            if (type === 'reset_timer')
              return {
                ...current,
                timer: null,
                timerRemaining: undefined,
                timerTaskId: undefined,
                timerDate: undefined,
              };
            const at = Date.now();
            return current.timer !== null && current.timer > at
              ? { ...current, timer: null, timerRemaining: current.timer - at }
              : current;
          }),
      };
    }
    if (type !== 'create_task' && type !== 'create_timer_task') {
      const change =
        prepareVoiceChange(
          data,
          type,
          targets,
          today,
          requestId,
          action.quantities,
        ) ?? prepareVoiceNote(data, type, targets, today, requestId);
      return typeof change === 'string'
        ? change
        : {
            description: change.description,
            apply: () =>
              setData((current) => {
                const next = change.update(current);
                return type === 'delete_list' && household?.members?.length
                  ? { ...next, tasks: current.tasks, days: current.days }
                  : next;
              }),
          };
    }
    const [title, listName, minutes] = targets;
    const list =
      type === 'create_timer_task'
        ? uniqueVoiceMatch(
            diaryLists(data).filter((entry) => entry.kind === 'timer'),
            listName,
          )
        : undefined;
    const focusMinutes =
      type === 'create_timer_task' ? Number(minutes) : undefined;
    if (
      type === 'create_timer_task' &&
      (!list ||
        !Number.isInteger(focusMinutes) ||
        Number(minutes) < 1 ||
        Number(minutes) > 1440)
    )
      return 'Укажи список дел по таймеру и число минут за подход.';
    const duplicate = matchSpokenTask(
      [
        ...data.tasks.filter(
          (task) =>
            !task.done &&
            !task.transferredTo &&
            !task.id.startsWith('household:'),
        ),
        ...(household?.tasks ?? []).filter(
          (task) => !task.deleted_at && !task.completed_on,
        ),
      ],
      title,
    );
    if (duplicate)
      return `Дело «${duplicate.title}» уже есть. Его можно добавить в план на сегодня.`;
    return {
      description: `Добавить в список «${list?.title ?? 'Дела'}» · ${title}${focusMinutes ? ` · ${focusMinutes} мин` : ''}`,
      apply: async () => {
        const task = {
          ...createInboxTask(title, today, undefined, requestId),
          ...(list && { listId: list.id }),
          ...(focusMinutes && {
            completion: { kind: 'focus' as const, minutes: focusMinutes },
          }),
        };

        if (household?.session && household.members?.length) {
          await household.session.saveHouseholdTask({
            title: task.title,
            schedule: undefined,
            assignee: null,
            listId: list?.id ?? 'inbox',
            autoPlan: list?.kind !== 'timer' || list.planMode !== 'off',
            focusMinutes,
            originalId: requestId,
          });
          await household.refresh();
          return;
        }
        if (household?.session && (!household.members || household.error))
          throw new Error('Household status unavailable');
        setData((current) =>
          current.tasks.some((item) => item.id === requestId)
            ? current
            : { ...current, tasks: [...current.tasks, task] },
        );
      },
    };
  };

  return { context, prepareAction };
}
