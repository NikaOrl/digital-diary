import type { ReactNode } from 'react';

import type { Task } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { updateTask } from '../planning/dayPlan';
import { EditorDialog } from '../ui/EditorDialog';
import { TaskForm } from './TaskForm';

export function TaskEditor({
  task,
  today,
  listStartsOn,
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
  listStartsOn?: string;
  setData: UpdateDiary;
  close: () => void;
  options?: ReactNode;
  save?: (
    title: string,
    schedule: Task['schedule'],
    focusMinutes?: number,
    focusActive?: boolean,
    description?: string,
  ) => void;
  timed?: boolean;
  titleOnly?: boolean;
  saving?: boolean;
  journal?: boolean;
}) {
  return (
    <EditorDialog
      pending={saving}
      journal={journal}
      title="Редактировать дело"
      onClose={close}
    >
      {options}
      <TaskForm
        key={task.id}
        task={task}
        today={today}
        listStartsOn={listStartsOn}
        timed={timed}
        titleOnly={titleOnly}
        disabled={saving}
        onCancel={close}
        onSave={
          save ??
          ((title, schedule, focusMinutes, focusActive, description) => {
            setData((current) =>
              updateTask(
                current,
                task.id,
                today,
                title,
                schedule,
                focusMinutes,
                focusActive,
                description,
              ),
            );
            close();
          })
        }
      />
    </EditorDialog>
  );
}
