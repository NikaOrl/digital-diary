import { useContext, useState } from 'react';
import { Text, View } from 'react-native';

import type { Task } from '../../diary';
import type { HouseholdTask } from '../data/household';
import { Household } from '../data/useHousehold';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { TaskForm } from './TaskForm';

export function HouseholdTasks({ today }: { today: string }) {
  const household = useContext(Household);
  const [editing, setEditing] = useState<HouseholdTask | 'new'>();
  if (!household?.members?.length || !household.session) {
    const status = !household?.session
      ? 'Войди в дневник, чтобы пользоваться семейными делами.'
      : household.error
        ? 'Не удалось проверить семейную группу.'
        : household.members === undefined
          ? 'Проверяю семейную группу…'
          : 'Семейная группа пока не подключена.';
    return (
      <Card
        title="Семейные дела"
        accessory={
          household?.error && (
            <Button
              label="Повторить"
              onPress={() => void household.refresh()}
            />
          )
        }
      >
        <Text style={styles.muted}>{status}</Text>
      </Card>
    );
  }
  const { members, tasks, refresh, session } = household;
  return (
    <Card
      title="Семейные дела"
      accessory={<Button label="+ Дело" onPress={() => setEditing('new')} />}
    >
      {!tasks.length && <Text style={styles.muted}>Пока нет общих дел.</Text>}
      {tasks.map((task) => (
        <View key={task.id} style={[styles.task, styles.row]}>
          <View style={styles.habitDetails}>
            <Text
              style={[styles.taskTitle, !!task.completed_on && styles.crossed]}
            >
              {task.title}
            </Text>
            <Text style={styles.smallLabel}>
              {members.find((member) => member.owner_id === task.assignee_id)
                ?.display_name ?? 'Без исполнителя'}
              {task.claimed_by
                ? ` · В плане: ${members.find((member) => member.owner_id === task.claimed_by)?.display_name ?? ''}`
                : ''}
              {task.schedule_date ? ` · ${task.schedule_date}` : ''}
            </Text>
          </View>
          <Button
            icon="✎"
            accessibilityLabel={`Редактировать — ${task.title}`}
            onPress={() => setEditing(task)}
          />
        </View>
      ))}
      {editing && (
        <HouseholdTaskEditor
          key={editing === 'new' ? 'new' : editing.id}
          task={editing === 'new' ? undefined : editing}
          today={today}
          members={members}
          close={() => setEditing(undefined)}
          save={async (id, title, schedule, assignee) => {
            await session.saveHouseholdTask(id, title, schedule, assignee);
            await refresh();
          }}
        />
      )}
    </Card>
  );
}

function HouseholdTaskEditor({
  task,
  today,
  members,
  close,
  save,
}: {
  task?: HouseholdTask;
  today: string;
  members: NonNullable<React.ContextType<typeof Household>>['members'];
  close: () => void;
  save: (
    id: string | undefined,
    title: string,
    schedule: Task['schedule'],
    assignee: string | null,
  ) => Promise<void>;
}) {
  const [assignee, setAssignee] = useState(task?.assignee_id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const draft: Task | undefined = task && {
    id: task.id,
    title: task.title,
    time: '',
    date: today,
    done: Boolean(task.completed_on),
    schedule:
      task.schedule_kind && task.schedule_date
        ? { kind: task.schedule_kind, date: task.schedule_date }
        : undefined,
  };
  return (
    <EditorDialog onClose={close}>
      <DialogPanel
        title={task ? 'Семейное дело' : 'Новое семейное дело'}
        onClose={close}
      >
        <Text style={styles.smallLabel}>Исполнитель</Text>
        <View style={styles.row}>
          <Button
            label="Кто угодно"
            active={!assignee}
            onPress={() => setAssignee(null)}
          />
          {members?.map((member) => (
            <Button
              key={member.owner_id}
              label={member.display_name}
              active={assignee === member.owner_id}
              disabled={Boolean(
                task?.claimed_by && task.claimed_by !== member.owner_id,
              )}
              onPress={() => setAssignee(member.owner_id)}
            />
          ))}
        </View>
        {Boolean(error) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <TaskForm
          task={draft}
          today={today}
          onSave={(title, schedule) => {
            if (busy) return;
            setBusy(true);
            void save(task?.id, title, schedule, assignee)
              .then(close)
              .catch(() => {
                setError(
                  'Не удалось сохранить семейное дело. Попробуй ещё раз.',
                );
              })
              .finally(() => setBusy(false));
          }}
          onCancel={close}
        />
      </DialogPanel>
    </EditorDialog>
  );
}
