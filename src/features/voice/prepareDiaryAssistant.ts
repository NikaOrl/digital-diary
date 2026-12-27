import { type Diary, recurrenceUnits, taskDoneForDay } from '../../../diary';
import type { AssistantTaskDraft } from '../../../supabase/functions/_shared/diaryAssistantAction';
import type {
  useCalendarMonth,
  useGoogleConnection,
} from '../../data/googleCalendar';
import type { UpdateDiary } from '../../data/types';
import type { useHousehold } from '../../data/useHousehold';
import { tasksForDay } from '../../planning/dayPlan';
import { focusPlanTasks } from '../../planning/focusPlan';
import { prepareTaskCreation } from '../../planning/taskCreation';
import { diaryLists, inboxId } from '../../planning/taskLists';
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
  function prepareCreation(
    draft: AssistantTaskDraft,
    requestId: string,
    legacy = false,
  ): ReturnType<PrepareVoiceAction> {
    if (
      draft.date !== undefined &&
      (draft.startsOn !== undefined || draft.deadline !== undefined)
    )
      return 'Укажи фиксированную дату или период с началом и дедлайном.';
    const list =
      draft.listName && uniqueVoiceMatch(diaryLists(data), draft.listName);
    if (draft.listName && !list)
      return `Уточни название списка «${draft.listName}».`;
    const assigneeName = draft.assigneeName?.trim();
    const namedAssignee =
      assigneeName &&
      !['без исполнителя', 'unassigned'].includes(
        assigneeName.toLocaleLowerCase('ru'),
      );
    const assignee =
      namedAssignee &&
      uniqueVoiceMatch(
        (household?.members ?? []).map((member) => ({
          ...member,
          title: member.display_name,
        })),
        assigneeName,
      );
    if (namedAssignee && !assignee)
      return household?.session && (!household.members || household.error)
        ? 'Не удалось проверить участников семьи. Проверь подключение и попробуй ещё раз.'
        : household?.members?.length
          ? `Уточни имя исполнителя «${assigneeName}» как в списке семьи.`
          : 'Исполнителя можно выбрать только в подключённой семье. Оставить дело без исполнителя?';
    const prepared = prepareTaskCreation({
      data,
      today,
      setData,
      requestId,
      household,
      revalidate: true,
      draft: {
        kind: draft.kind,
        title: draft.title,
        description: draft.description,
        listId: list ? list.id : undefined,
        assigneeId: assignee ? assignee.owner_id : undefined,
        focusMinutes: draft.focusMinutes,
        recurrence:
          draft.recurrenceCount !== undefined ||
          draft.recurrenceUnit !== undefined
            ? { count: draft.recurrenceCount, unit: draft.recurrenceUnit }
            : undefined,
        schedule:
          draft.date !== undefined
            ? { kind: 'date', date: draft.date }
            : draft.startsOn !== undefined
              ? {
                  kind: 'period',
                  startsOn: draft.startsOn,
                  date: draft.deadline,
                }
              : draft.deadline !== undefined
                ? { kind: 'deadline', date: draft.deadline }
                : undefined,
      },
    });
    if (typeof prepared === 'string' || (legacy && draft.kind === 'recurring'))
      return prepared;

    const listId = list ? list.id : inboxId;
    const candidates: { title: string }[] =
      draft.kind === 'recurring'
        ? (data.recurringTasks ?? []).filter(
            (task) => task.id !== requestId && task.listId === listId,
          )
        : [
            ...data.tasks.filter(
              (task) =>
                task.id !== requestId &&
                !task.done &&
                !task.transferredTo &&
                !task.id.startsWith('household:') &&
                (legacy || (task.listId ?? inboxId) === listId),
            ),
            ...(household?.tasks ?? []).filter(
              (task) =>
                !(
                  task.origin_owner_id === household.session?.ownerId &&
                  task.origin_task_id === requestId
                ) &&
                !task.deleted_at &&
                !task.completed_on &&
                (legacy || task.list_id === listId),
            ),
          ];
    const key = (title: string) =>
      title
        .normalize('NFKC')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase('ru')
        .replaceAll('ё', 'е');
    const title = key(draft.title);
    const duplicate = legacy
      ? matchSpokenTask(candidates, draft.title)
      : candidates.find((candidate) => key(candidate.title) === title);
    return duplicate
      ? `Дело «${duplicate.title}» уже есть.${legacy ? ' Его можно добавить в план на сегодня.' : ''}`
      : prepared;
  }

  const prepareAction: PrepareVoiceAction = (action, requestId) => {
    const { type, targets } = action;
    if (type === 'create_task_draft')
      return action.taskDraft
        ? prepareCreation(action.taskDraft, requestId)
        : 'Уточни тип и название дела.';
    if (type === 'create_task')
      return prepareCreation(
        { kind: 'manual', title: targets[0] },
        requestId,
        true,
      );
    if (type === 'create_timer_task') {
      const [title, listName, minutes] = targets;
      if (!listName || minutes === undefined)
        return 'Укажи список и число минут за подход.';
      return prepareCreation(
        { kind: 'timer', title, listName, focusMinutes: Number(minutes) },
        requestId,
        true,
      );
    }
    if (type === 'create_recurring') {
      const [title, listName, count, unit] = targets;
      const recurrenceUnit = recurrenceUnits.find((entry) => entry === unit);
      if (!listName || !recurrenceUnit)
        return 'Укажи список дел и интервал повтора.';
      return prepareCreation(
        {
          kind: 'recurring',
          title,
          listName,
          recurrenceCount: Number(count),
          recurrenceUnit,
        },
        requestId,
        true,
      );
    }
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
  };

  return { context, prepareAction, today };
}
