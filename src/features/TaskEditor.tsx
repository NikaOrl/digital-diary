import type { ReactNode } from 'react';

import type { Task } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { updateTask } from '../planning/dayPlan';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { TaskForm } from './TaskForm';

export function TaskEditor({
  task,
  today,
  setData,
  close,
  options,
  save,
}: {
  task: Task;
  today: string;
  setData: UpdateDiary;
  close: () => void;
  options?: ReactNode;
  save?: (title: string, schedule: Task['schedule']) => void;
}) {
  return (
    <EditorDialog onClose={close}>
      <DialogPanel title="Редактировать дело" onClose={close}>
        {options}
        <TaskForm
          key={task.id}
          task={task}
          today={today}
          onCancel={close}
          onSave={
            save ??
            ((title, schedule) => {
              setData((current) =>
                updateTask(current, task.id, today, title, schedule),
              );
              close();
            })
          }
        />
      </DialogPanel>
    </EditorDialog>
  );
}
