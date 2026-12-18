import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { Task } from '../../diary';
import type { FocusEntry } from '../data/focusReference';
import type { UpdateDiary } from '../data/types';
import { Button } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { FocusHistory } from './FocusHistory';
import { ManualTime } from './ManualTime';

export function PublicationDetails({
  task,
  note,
  entries,
  today,
  timerBusy,
  setData,
  saveNote,
  openTimer,
  close,
}: {
  task: Task;
  note: string;
  entries: FocusEntry[];
  today: string;
  timerBusy: boolean;
  setData: UpdateDiary;
  saveNote: (note: string) => void;
  openTimer: () => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(note);
  const [screen, setScreen] = useState<'publication' | 'history' | 'manual'>(
    'publication',
  );
  const back = () => setScreen('publication');
  if (screen === 'history')
    return (
      <FocusHistory
        title={task.title}
        entries={entries}
        today={today}
        setData={setData}
        close={back}
      />
    );
  if (screen === 'manual')
    return (
      <ManualTime
        task={task}
        category="content"
        today={today}
        setData={setData}
        close={back}
      />
    );

  const minutes = entries.reduce((sum, entry) => sum + entry.minutes, 0);
  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal title={task.title} onClose={close}>
        <View style={local.section}>
          <View style={[styles.row, local.heading]}>
            <Text style={styles.heading}>Время</Text>
            <Text style={styles.points}>{minutes} мин</Text>
          </View>
          <View style={styles.row}>
            <Button
              label="Запустить таймер"
              active
              disabled={
                task.done ||
                timerBusy ||
                task.date !== today ||
                task.inPlan === false ||
                !!task.transferredTo
              }
              onPress={openTimer}
            />
            <Button
              label="Внести вручную"
              onPress={() => setScreen('manual')}
            />
            {!!entries.length && (
              <Button label="История" onPress={() => setScreen('history')} />
            )}
          </View>
        </View>
        <View style={local.section}>
          <Text style={styles.heading}>Заметка</Text>
          <TextInput
            accessibilityLabel="Заметка к публикации"
            placeholder="Например, какие кадры добавить"
            multiline
            maxLength={240}
            value={draft}
            style={[styles.input, local.note]}
            onChangeText={setDraft}
          />
          <Button
            label="Сохранить заметку"
            disabled={draft.trim() === note}
            onPress={() => saveNote(draft.trim())}
          />
        </View>
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  section: { gap: 8 },
  heading: { justifyContent: 'space-between' },
  note: { minHeight: 76, textAlignVertical: 'top' },
});
