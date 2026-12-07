import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { type DiaryList, id, isDiaryDate, type PlanMode } from '../../diary';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const listTypes = { tasks: 'Дела', shopping: 'Покупки' } as const;
const planModes = {
  manual: 'Добавлять вручную',
  deadline: 'Автоматически по дате',
  off: 'Без плана дня',
} satisfies Record<PlanMode, string>;

export function TaskListEditor({
  list,
  onSave,
  onCancel,
}: {
  list?: DiaryList;
  onSave: (list: DiaryList) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(list?.title ?? '');
  const [kind, setKind] = useState<DiaryList['kind']>(list?.kind ?? 'tasks');
  const [planMode, setPlanMode] = useState<PlanMode>(
    list?.kind === 'tasks' ? list.planMode : 'manual',
  );
  const [deadline, setDeadline] = useState(
    list?.kind === 'tasks' ? (list.deadline ?? '') : '',
  );
  const canSave =
    !!title.trim() &&
    (kind === 'shopping' || !deadline || isDiaryDate(deadline));

  function save() {
    if (!canSave) return;
    const entry = { id: list?.id ?? id(), title: title.trim() };
    onSave(
      kind === 'shopping'
        ? { ...entry, kind }
        : { ...entry, kind, planMode, deadline: deadline || undefined },
    );
  }

  return (
    <Card title={list ? 'Настройки списка' : 'Новый список'}>
      <TextInput
        accessibilityLabel="Название списка"
        placeholder="Например, поездка в Казахстан"
        value={title}
        onChangeText={setTitle}
        style={styles.input}
      />
      {!list && (
        <View style={styles.row}>
          {(['tasks', 'shopping'] as const).map((option) => (
            <Button
              key={option}
              label={listTypes[option]}
              active={kind === option}
              onPress={() => setKind(option)}
            />
          ))}
        </View>
      )}
      {kind === 'tasks' && (
        <>
          <View style={styles.row}>
            {(['manual', 'deadline', 'off'] as const).map((option) => (
              <Button
                key={option}
                label={planModes[option]}
                active={planMode === option}
                onPress={() => setPlanMode(option)}
              />
            ))}
          </View>
          <TextInput
            accessibilityLabel="Общий дедлайн списка"
            placeholder="Общий дедлайн · ГГГГ-ММ-ДД"
            value={deadline}
            onChangeText={setDeadline}
            style={styles.input}
          />
        </>
      )}
      <View style={styles.row}>
        <Button label="Сохранить" active disabled={!canSave} onPress={save} />
        <Button label="Отмена" onPress={onCancel} />
      </View>
    </Card>
  );
}
