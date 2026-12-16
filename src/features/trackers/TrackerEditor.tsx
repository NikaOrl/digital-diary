import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { id } from '../../../diary';
import {
  type Tracker,
  type TrackerPalette,
  trackerPalettes,
} from '../../data/trackers';
import { Button } from '../../ui/components';
import { DialogActionButton, DialogActions } from '../../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';

const paletteLabels: Record<TrackerPalette, string> = {
  forest: 'Лес',
  twilight: 'Сумерки',
  ocean: 'Океан',
};

export function TrackerEditor({
  tracker,
  onClose,
  onSave,
  onDelete,
}: {
  tracker?: Tracker;
  onClose: () => void;
  onSave: (tracker: Tracker) => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState(tracker?.title ?? '');
  const [palette, setPalette] = useState<TrackerPalette>(
    tracker?.palette ?? 'forest',
  );
  const [options, setOptions] = useState(
    () => tracker?.options ?? [{ id: id(), title: '' }],
  );

  return (
    <EditorDialog onClose={onClose}>
      <DialogPanel
        journal
        title={tracker ? 'Настройки трекера' : 'Новый трекер'}
        onClose={onClose}
      >
        <TextInput
          accessibilityLabel="Название трекера"
          placeholder="Название трекера"
          style={styles.input}
          value={title}
          maxLength={100}
          onChangeText={setTitle}
        />
        <View style={styles.row}>
          {(Object.keys(paletteLabels) as TrackerPalette[]).map((key) => (
            <View key={key} style={styles.group}>
              <Button
                label={paletteLabels[key]}
                active={palette === key}
                onPress={() => setPalette(key)}
              />
              <View style={styles.row}>
                {trackerPalettes[key].slice(0, options.length).map((color) => (
                  <View
                    key={color}
                    style={[local.swatch, { backgroundColor: color }]}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
        <Text style={styles.heading}>Варианты ответа</Text>
        {options.map((option, index) => (
          <View key={option.id} style={styles.row}>
            <View
              style={[
                local.swatch,
                { backgroundColor: trackerPalettes[palette][index] },
              ]}
            />
            <TextInput
              accessibilityLabel={`Вариант ${index + 1}`}
              placeholder={`Вариант ${index + 1}`}
              style={[styles.input, local.option]}
              value={option.title}
              maxLength={80}
              onChangeText={(text) =>
                setOptions((current) =>
                  current.map((item) =>
                    item.id === option.id ? { ...item, title: text } : item,
                  ),
                )
              }
            />
            {options.length > 1 &&
              !Object.values(tracker?.entries ?? {}).includes(option.id) && (
                <Button
                  label="Убрать"
                  accessibilityLabel={`Убрать вариант ${index + 1}`}
                  onPress={() =>
                    setOptions((current) =>
                      current.filter((item) => item.id !== option.id),
                    )
                  }
                />
              )}
          </View>
        ))}
        <DialogActions>
          {options.length < 6 && (
            <Button
              label="Добавить вариант"
              onPress={() =>
                setOptions((current) => [...current, { id: id(), title: '' }])
              }
            />
          )}
          <Button
            label="Сохранить"
            active
            disabled={
              !title.trim() || options.some((option) => !option.title.trim())
            }
            onPress={() =>
              onSave({
                id: tracker?.id ?? id(),
                title: title.trim(),
                palette,
                options: options.map((option) => ({
                  ...option,
                  title: option.title.trim(),
                })),
                entries: tracker?.entries ?? {},
              })
            }
          />
        </DialogActions>
        {onDelete && (
          <DialogActions>
            <DialogActionButton
              label="Удалить трекер"
              tone="danger"
              onPress={onDelete}
            />
          </DialogActions>
        )}
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  swatch: { width: 12, height: 12, borderRadius: 3 },
  option: { flex: 1, minWidth: 100 },
});
