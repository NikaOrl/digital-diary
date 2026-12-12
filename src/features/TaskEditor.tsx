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
  timed,
  titleOnly,
  saving,
  journal,
}: {
  task: Task;
  today: string;
  setData: UpdateDiary;
  close: () => void;
  options?: ReactNode;
  save?: (
    title: string,
    schedule: Task['schedule'],
    focusMinutes?: number,
  ) => void;
  timed?: boolean;
  titleOnly?: boolean;
  saving?: boolean;
  journal?: boolean;
}) {
  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal={journal} title="Редактировать дело" onClose={close}>
        {options}
        <TaskForm
          key={task.id}
          task={task}
          today={today}
          timed={timed}
          titleOnly={titleOnly}
          disabled={saving}
          onCancel={close}
          onSave={
            save ??
            ((title, schedule, focusMinutes) => {
              setData((current) =>
                updateTask(
                  current,
                  task.id,
                  today,
                  title,
                  schedule,
                  focusMinutes,
                ),
              );
              close();
            })
          }
        />
      </DialogPanel>
    </EditorDialog>
  );
}
