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
}: {
  task: Task;
  today: string;
  setData: UpdateDiary;
  close: () => void;
}) {
  return (
    <EditorDialog onClose={close}>
      <DialogPanel title="Редактировать дело" onClose={close}>
        <TaskForm
          key={task.id}
          task={task}
          today={today}
          onCancel={close}
          onSave={(title, schedule) => {
            setData((current) =>
              updateTask(current, task.id, today, title, schedule),
            );
            close();
          }}
        />
      </DialogPanel>
    </EditorDialog>
  );
}
