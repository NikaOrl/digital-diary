import { StyleSheet, Text, View } from 'react-native';

import { focusLabels, type StudyLanguage, type Task } from '../../diary';
import { Button } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export type FocusTarget = { language: StudyLanguage } | { taskId: string };

export function FocusTargetDialog({
  tasks,
  selected,
  onSelect,
  close,
}: {
  tasks: Task[];
  selected?: FocusTarget;
  onSelect: (target: FocusTarget) => void;
  close: () => void;
}) {
  const groups = [
    {
      title: 'Контент',
      tasks: tasks.filter((task) => task.source?.kind === 'content'),
    },
    {
      title: 'Дела по таймеру',
      tasks: tasks.filter((task) => task.source?.kind !== 'content'),
    },
  ];
  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal title="На чём сфокусироваться?" onClose={close}>
        <View style={styles.group}>
          <Text style={styles.smallLabel}>Языки</Text>
          <View style={styles.row}>
            {(['dutch', 'english'] as const).map((language) => (
              <Button
                key={language}
                label={focusLabels[language]}
                active={
                  !!selected &&
                  'language' in selected &&
                  selected.language === language
                }
                onPress={() => onSelect({ language })}
              />
            ))}
          </View>
        </View>
        {groups
          .filter((group) => group.tasks.length)
          .map((group) => (
            <View key={group.title} style={styles.group}>
              <Text style={styles.smallLabel}>{group.title}</Text>
              {group.tasks.map((task) => (
                <Button
                  key={task.id}
                  label={task.title}
                  style={local.choice}
                  active={
                    !!selected &&
                    'taskId' in selected &&
                    selected.taskId === task.id
                  }
                  onPress={() => onSelect({ taskId: task.id })}
                />
              ))}
            </View>
          ))}
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({ choice: { alignSelf: 'stretch' } });
