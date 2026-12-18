import {
  type Diary,
  type HealthDay,
  isDiaryDate,
  logFocus,
  maxRecurrenceInterval,
  recurrenceUnits,
  removeFocusEntry,
} from '../../diary';
import type { AssistantAction } from '../../supabase/functions/_shared/diaryAssistantAction';
import { createTrip } from '../data/content';
import { focusReference } from '../data/focusReference';
import { isTrackerPalette } from '../data/trackers';
import { focusPlanTasks } from './focusPlan';
import {
  diaryLists,
  inboxId,
  removeDiaryList,
  saveDiaryList,
} from './taskLists';
import { uniqueVoiceMatch, type VoiceChange } from './voiceActions';

export function prepareVoiceNote(
  diary: Diary,
  action: AssistantAction['type'],
  targets: readonly string[],
  today: string,
  requestId: string,
): VoiceChange | string {
  const [title, value, extra] = targets;
  switch (action) {
    case 'create_recurring':
    case 'change_recurrence': {
      const creating = action === 'create_recurring';
      const list =
        creating &&
        uniqueVoiceMatch(
          diaryLists(diary).filter((entry) => entry.kind === 'recurring'),
          value,
        );
      const task =
        !creating && uniqueVoiceMatch(diary.recurringTasks ?? [], title);
      const count = Number(creating ? extra : value);
      const unit = recurrenceUnits.find(
        (entry) => entry === (creating ? targets[3] : extra),
      );
      if (
        (!list && !task) ||
        !unit ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > maxRecurrenceInterval
      )
        return 'Укажи название, список регулярных дел и интервал повтора.';
      return {
        description: `${creating ? 'Создать' : 'Изменить повтор'} · ${title} · ${count} ${{ days: 'дн.', weeks: 'нед.', months: 'мес.', years: 'г.' }[unit]}`,
        update: (current) => ({
          ...current,
          recurringTasks: list
            ? [
                ...(current.recurringTasks ?? []).filter(
                  (entry) => entry.id !== requestId,
                ),
                {
                  id: requestId,
                  title,
                  listId: list.id,
                  interval: count,
                  unit,
                },
              ]
            : current.recurringTasks?.map((entry) =>
                entry.id === (task ? task.id : undefined)
                  ? { ...entry, interval: count, unit }
                  : entry,
              ),
        }),
      };
    }
    case 'create_tracker': {
      if (
        !isTrackerPalette(value) ||
        uniqueVoiceMatch(diary.trackers ?? [], title)
      )
        return 'Укажи свободное название трекера и палитру.';
      const options = targets
        .slice(2)
        .map((name, index) => ({ id: `${requestId}-${index}`, title: name }));
      return {
        description: `Создать трекер «${title}» · ${options.map((option) => option.title).join(', ')}`,
        update: (current) =>
          current.trackers?.some((tracker) => tracker.id === requestId)
            ? current
            : {
                ...current,
                trackers: [
                  ...(current.trackers ?? []),
                  {
                    id: requestId,
                    title,
                    palette: value,
                    options,
                    entries: {},
                  },
                ],
              },
      };
    }
    case 'rename_tracker':
    case 'delete_tracker': {
      const tracker = uniqueVoiceMatch(diary.trackers ?? [], title);
      if (!tracker) return 'Уточни название пользовательского трекера.';
      return {
        description:
          action === 'rename_tracker'
            ? `Переименовать «${tracker.title}» → «${value}»`
            : `Удалить трекер «${tracker.title}» со всеми отметками`,
        update: (current) => ({
          ...current,
          trackers: current.trackers?.flatMap((entry) =>
            entry.id !== tracker.id
              ? [entry]
              : action === 'rename_tracker'
                ? [{ ...entry, title: value }]
                : [],
          ),
        }),
      };
    }
    case 'delete_focus': {
      const refs = new Set(
        diary.tasks
          .filter(
            (task) =>
              task.title.toLocaleLowerCase('ru') ===
              title.toLocaleLowerCase('ru'),
          )
          .map((task) => focusReference(task.id, task)),
      );
      const entries = (diary.focusLog ?? []).filter(
        (entry) =>
          entry.date === value &&
          entry.minutes === Number(extra) &&
          entry.taskId &&
          refs.has(entry.taskId),
      );
      if (entries.length !== 1)
        return 'Уточни название дела, дату и минуты одной записи.';
      return {
        description: `Удалить запись фокуса · ${title} · ${value} · ${extra} мин`,
        update: (current) => removeFocusEntry(current, entries[0].id),
      };
    }
    case 'delete_list': {
      const list = uniqueVoiceMatch(diaryLists(diary), title);
      if (!list || list.id === inboxId)
        return 'Укажи название списка, который можно удалить.';
      return {
        description: `Удалить список «${list.title}» вместе с его содержимым`,
        update: (current) => removeDiaryList(current, list.id),
      };
    }
    case 'create_list': {
      if (!['tasks', 'timer', 'shopping', 'recurring'].includes(value))
        return 'Укажи тип списка.';
      if (uniqueVoiceMatch(diaryLists(diary), title))
        return 'Список с таким названием уже есть.';
      return {
        description: `Создать список «${title}»`,
        update: (current) =>
          saveDiaryList(
            current,
            value === 'tasks' || value === 'timer'
              ? { id: requestId, title, kind: value, planMode: 'manual' }
              : {
                  id: requestId,
                  title,
                  kind: value === 'recurring' ? 'recurring' : 'shopping',
                },
          ),
      };
    }
    case 'set_health': {
      const field = title as keyof HealthDay;
      const labels = {
        water: 'Вода, стаканы',
        meals: 'Питание',
        sleep: 'Сон',
        symptoms: 'Самочувствие',
        workout: 'Тренировка',
        periodStart: 'Начало цикла',
      };
      if (!Object.hasOwn(labels, field))
        return 'Уточни, какую запись о здоровье нужно изменить.';
      const water = Number(value);
      if (
        field === 'water' &&
        (!Number.isInteger(water) || water < 0 || water > 100)
      )
        return 'Назови количество стаканов воды.';
      if (field === 'periodStart' && value !== 'true' && value !== 'false')
        return 'Уточни, нужно поставить или снять отметку начала цикла.';
      const next =
        field === 'water'
          ? water
          : field === 'periodStart'
            ? value === 'true'
            : value;
      const label = typeof next === 'boolean' ? (next ? 'Да' : 'Нет') : value;
      return {
        description: `${labels[field]} · ${label}`,
        update: (current) => ({
          ...current,
          health: {
            ...current.health,
            [today]: { ...current.health?.[today], [field]: next },
          },
        }),
      };
    }
    case 'add_word':
    case 'delete_word': {
      const language =
        title === 'dutch' || title === 'english' ? title : undefined;
      if (!language) return 'Укажи язык: английский или нидерландский.';
      const label = language === 'dutch' ? 'Нидерландский' : 'Английский';
      const word = uniqueVoiceMatch(
        (diary.languages?.[language]?.words ?? []).map((item) => ({
          ...item,
          title: item.term,
        })),
        value,
      );
      if (action === 'delete_word' && !word)
        return 'Не удалось однозначно найти слово.';
      if (
        action === 'add_word' &&
        word?.term.toLocaleLowerCase() === value.toLocaleLowerCase()
      )
        return 'Это слово уже есть в словаре.';
      return {
        description:
          action === 'add_word'
            ? `${label} · добавить «${value}» · ${extra}`
            : `${label} · удалить «${value}»`,
        update: (current) => {
          const entry = current.languages?.[language] ?? {
            text: '',
            words: [],
          };
          const words =
            action === 'add_word'
              ? [
                  ...entry.words.filter((item) => item.id !== requestId),
                  { id: requestId, term: value, translation: extra, emoji: '' },
                ]
              : entry.words.filter((item) => item.id !== word?.id);
          return {
            ...current,
            languages: {
              ...current.languages,
              [language]: { ...entry, words },
            },
          };
        },
      };
    }
    case 'create_trip':
      if (!isDiaryDate(value)) return 'Укажи дату поездки.';
      return {
        description: `Добавить поездку «${title}» · ${value}`,
        update: (current) => createTrip(current, title, today, value),
      };
    case 'complete_content':
    case 'reopen_content': {
      const task = uniqueVoiceMatch(
        diary.tasks.filter(
          (item) =>
            item.source?.kind === 'content' &&
            item.id === item.source.externalId &&
            !item.transferredTo,
        ),
        title,
      );
      if (!task) return 'Уточни название контента вместе с каналом.';
      const done = action === 'complete_content';
      return {
        description: `${done ? 'Выполнить' : 'Вернуть'} «${task.title}»`,
        update: (current) => ({
          ...current,
          tasks: current.tasks.map((item) =>
            item.id === task.id
              ? { ...item, done, completedOn: done ? today : undefined }
              : item,
          ),
        }),
      };
    }
    case 'add_habit':
      return {
        description: `Добавить привычку «${title}»`,
        update: (current) =>
          current.habits.some((habit) => habit.id === requestId)
            ? current
            : {
                ...current,
                habits: [
                  ...current.habits,
                  { id: requestId, title, dates: [], createdOn: today },
                ],
              },
      };
    case 'rename_habit':
    case 'archive_habit': {
      const habit = uniqueVoiceMatch(
        diary.habits.filter((item) => !item.archivedOn),
        title,
      );
      if (!habit) return 'Уточни название привычки.';
      return {
        description:
          action === 'rename_habit'
            ? `Переименовать привычку «${habit.title}» → «${value}»`
            : `Убрать привычку «${habit.title}» в архив`,
        update: (current) => ({
          ...current,
          habits: current.habits.map((item) =>
            item.id !== habit.id
              ? item
              : action === 'rename_habit'
                ? { ...item, title: value }
                : { ...item, archivedOn: today },
          ),
        }),
      };
    }
    case 'log_focus': {
      const task = uniqueVoiceMatch(focusPlanTasks(diary, today), title);
      const minutes = Number(value);
      if (!task || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
        return 'Назови дело с таймером из плана на сегодня и количество минут.';
      return {
        description: `Внести ${minutes} мин · ${task.title}`,
        update: (current) =>
          focusPlanTasks(current, today).some((item) => item.id === task.id)
            ? logFocus(current, {
                id: requestId,
                date: today,
                minutes,
                category:
                  task.source?.kind === 'content' ? 'content' : 'personal',
                taskId: focusReference(task.id, task),
                source: 'manual',
              })
            : current,
      };
    }
    default:
      return 'Эта команда пока недоступна.';
  }
}
