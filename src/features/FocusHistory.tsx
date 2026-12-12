import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { removeFocusEntry } from '../../diary';
import { focusEntriesByDay } from '../data/focusHistory';
import type { FocusEntry } from '../data/focusReference';
import type { UpdateDiary } from '../data/types';
import { Button } from '../ui/components';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { ManualTime } from './ManualTime';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function FocusHistory({
  entries,
  title,
  titleForEntry,
  today,
  setData,
  close,
}: {
  entries: FocusEntry[];
  title: string;
  titleForEntry?: (entry: FocusEntry) => string;
  today: string;
  setData: UpdateDiary;
  close: () => void;
}) {
  const [expandedDay, setExpandedDay] = useState<string>();
  const [deleteId, setDeleteId] = useState<string>();
  const [editingId, setEditingId] = useState<string>();
  const editing = entries.find((entry) => entry.id === editingId);
  if (editing)
    return (
      <ManualTime
        key={editing.id}
        entry={editing}
        title={titleForEntry?.(editing) ?? title}
        category={editing.category}
        today={today}
        setData={setData}
        close={() => setEditingId(undefined)}
      />
    );

  const deleting = entries.find((entry) => entry.id === deleteId);
  if (deleting) {
    const cancelDelete = () => setDeleteId(undefined);
    return (
      <EditorDialog maxWidth={420} onClose={cancelDelete}>
        <DialogPanel
          journal
          title="Удалить запись таймера?"
          onClose={cancelDelete}
        >
          <Text style={styles.muted}>
            {deleting.minutes} мин за{' '}
            {dateFormat.format(new Date(`${deleting.date}T12:00:00`))} будут
            вычтены из итогов.
          </Text>
          <DialogActions>
            <DialogActionButton label="Отмена" onPress={cancelDelete} />
            <DialogActionButton
              label="Удалить"
              tone="danger"
              onPress={() => {
                setData((current) => removeFocusEntry(current, deleting.id));
                cancelDelete();
              }}
            />
          </DialogActions>
        </DialogPanel>
      </EditorDialog>
    );
  }

  const days = focusEntriesByDay(entries);
  function entryActions(entry: FocusEntry) {
    return (
      <>
        <Button
          icon="✎"
          accessibilityLabel={`Изменить время: ${entry.minutes} мин`}
          onPress={() => setEditingId(entry.id)}
        />
        <Button
          icon="×"
          accessibilityLabel={`Удалить запись: ${entry.minutes} мин`}
          onPress={() => setDeleteId(entry.id)}
        />
      </>
    );
  }

  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal title="История фокуса" onClose={close}>
        {!titleForEntry && <Text style={styles.taskTitle}>{title}</Text>}
        {!days.length && <Text style={styles.muted}>Записей пока нет.</Text>}
        {days.map(([day, group]) => {
          const caption = dateFormat.format(new Date(`${day}T12:00:00`));
          const expanded = expandedDay === day;
          return (
            <View key={day} style={local.day}>
              <View style={[styles.row, local.entry]}>
                <Text style={[styles.taskTitle, local.entryTitle]}>
                  {caption}
                </Text>
                <Text style={styles.points}>{group.minutes} мин</Text>
                {group.entries.length === 1 ? (
                  entryActions(group.entries[0])
                ) : (
                  <Button
                    icon={expanded ? '⌃' : '⌄'}
                    accessibilityLabel={`${expanded ? 'Свернуть' : 'Показать'} записи за ${caption}`}
                    onPress={() => setExpandedDay(expanded ? undefined : day)}
                  />
                )}
              </View>
              {expanded &&
                group.entries.length > 1 &&
                group.entries.map((entry) => (
                  <View
                    key={entry.id}
                    style={[styles.row, local.entry, local.detail]}
                  >
                    <Text style={[styles.taskTitle, local.entryTitle]}>
                      {titleForEntry?.(entry) ??
                        (entry.source === 'manual' ? 'Вручную' : 'Таймер')}
                    </Text>
                    <Text style={styles.smallLabel}>{entry.minutes} мин</Text>
                    {entryActions(entry)}
                  </View>
                ))}
            </View>
          );
        })}
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  day: { gap: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: '#DFE5D9' },
  entry: { flexWrap: 'nowrap' },
  entryTitle: { minWidth: 0 },
  detail: { paddingLeft: 12 },
});
