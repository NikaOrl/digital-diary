import {
  type Diary,
  id,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';

export const dayLimit = 5;

export function createInboxTask(
  title: string,
  date: string,
  schedule?: Task['schedule'],
  taskId = id(),
): Task {
  return {
    id: taskId,
    title: title.trim(),
    date,
    createdOn: date,
    done: false,
    completion: { kind: 'manual' },
    time: '',
    inPlan: false,
    schedule,
  };
}

export function planned(task: Task, date: string) {
  return task.inPlan !== false && task.date === date;
}

export function tasksForDay(diary: Diary, date: string) {
  return diary.tasks.filter((task) => planned(task, date));
}

export function hasPlanSpace(diary: Diary, task: Task, date: string) {
  const plan = tasksForDay(diary, date);
  return (
    plan.length < dayLimit &&
    (task.source?.kind !== 'content' ||
      !plan.some((item) => item.source?.kind === 'content'))
  );
}

export function oldestFirst(
  tasks: Task[],
  priority = (task: Task) => task.createdOn ?? task.date,
) {
  return [...tasks].sort((left, right) =>
    priority(left).localeCompare(priority(right)),
  );
}

export function taskDetails(task: Task) {
  if (task.schedule)
    return `${task.schedule.kind === 'deadline' ? 'До' : 'На'} ${task.schedule.date}`;
  if (task.time) return task.time;
  return 'Без даты';
}

export function availableForToday(
  diary: Diary,
  today: string,
  priority: (task: Task) => string,
) {
  return oldestFirst(
    diary.tasks.filter(
      (task) =>
        !task.transferredTo &&
        (planned(task, today)
          ? !taskDoneForDay(diary, task, today)
          : !task.done &&
            task.inPlan === false &&
            hasPlanSpace(diary, task, today) &&
            (task.schedule?.kind !== 'date' || task.schedule.date <= today)),
    ),
    priority,
  );
}

export function addToDay(
  diary: Diary,
  id: string,
  date: string,
  asMain = false,
): Diary {
  const task = diary.tasks.find((item) => item.id === id);
  if (
    !task ||
    (task.done && !(asMain && planned(task, date))) ||
    task.transferredTo ||
    (!planned(task, date) && task.inPlan !== false)
  )
    return diary;
  if (!planned(task, date) && !hasPlanSpace(diary, task, date)) return diary;
  if (
    asMain &&
    diary.tasks.some(
      (item) => item.id === diary.days[date]?.mainTaskId && planned(item, date),
    )
  )
    return diary;
  return {
    ...diary,
    tasks: diary.tasks.map((item) =>
      item.id === id
        ? {
            ...item,
            date,
            inPlan: true,
            completion: taskCompletion(item),
            createdOn: item.createdOn ?? item.date,
          }
        : item,
    ),
    days: asMain
      ? { ...diary.days, [date]: { ...diary.days[date], mainTaskId: id } }
      : diary.days,
  };
}

export function removeFromDay(diary: Diary, id: string, date: string): Diary {
  const task = diary.tasks.find(
    (item) => item.id === id && planned(item, date),
  );
  if (
    !task ||
    taskDoneForDay(diary, task, date) ||
    diary.days[date]?.mainTaskId === id
  )
    return diary;
  return {
    ...diary,
    tasks: diary.tasks.map((item) =>
      item.id === id
        ? { ...item, inPlan: false, createdOn: item.createdOn ?? item.date }
        : item,
    ),
  };
}

export function clearMainTask(diary: Diary, date: string): Diary {
  const day = diary.days[date];
  return day?.mainTaskId
    ? {
        ...diary,
        days: { ...diary.days, [date]: { ...day, mainTaskId: undefined } },
      }
    : diary;
}

export function transferTasks(
  diary: Diary,
  source: string,
  target: string,
  today: string,
  copies: ReadonlyMap<string, string>,
): Diary {
  if (
    source >= today ||
    target < today ||
    copies.size === 0 ||
    tasksForDay(diary, target).length + copies.size > dayLimit
  )
    return diary;
  const originals = tasksForDay(diary, source).filter(
    (task) =>
      copies.has(task.id) &&
      !taskDoneForDay(diary, task, source) &&
      !task.done &&
      !task.transferredTo,
  );
  if (
    originals.length !== copies.size ||
    [...tasksForDay(diary, target), ...originals].filter(
      (task) => task.source?.kind === 'content',
    ).length > 1
  )
    return diary;
  const newTasks = originals.map((task) => ({
    ...task,
    id: copies.get(task.id)!,
    date: target,
    createdOn: task.createdOn ?? task.date,
    inPlan: true,
    completion: taskCompletion(task),
    schedule:
      task.schedule?.kind === 'date'
        ? { ...task.schedule, date: target }
        : task.schedule,
  }));
  return {
    ...diary,
    tasks: [
      ...diary.tasks.map((task) =>
        copies.has(task.id)
          ? { ...task, transferredTo: copies.get(task.id) }
          : task,
      ),
      ...newTasks,
    ],
  };
}
