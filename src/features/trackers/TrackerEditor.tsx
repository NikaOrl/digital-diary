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
import { TouchPressable } from '../../ui/TouchPressable';

const paletteLabels: Record<TrackerPalette, string> = {
  forest: 'Лес',
  twilight: 'Сумерки',
  ocean: 'Океан',
  dawn: 'Рассвет',
  lavender: 'Лаванда',
  berry: 'Ягоды',
  amber: 'Янтарь',
  moss: 'Мох',
  glacier: 'Ледник',
  coral: 'Коралл',
  midnight: 'Полночь',
  terracotta: 'Терракота',
  garden: 'Сад',
  candy: 'Леденцы',
  graphite: 'Графит',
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
        <Text style={styles.heading}>Палитра</Text>
        <View style={styles.row}>
          {(Object.keys(paletteLabels) as TrackerPalette[]).map((key) => (
            <TouchPressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`Палитра «${paletteLabels[key]}»`}
              accessibilityState={{ selected: palette === key }}
              onPress={() => setPalette(key)}
              style={[
                styles.button,
                local.palette,
                palette === key && styles.active,
              ]}
            >
              <Text
                style={[
                  styles.smallLabel,
                  palette === key && styles.activeLabel,
                ]}
              >
                {paletteLabels[key]}
              </Text>
              <View style={local.paletteColors}>
                {trackerPalettes[key].map((color) => (
                  <View
                    key={color}
                    style={[local.previewSwatch, { backgroundColor: color }]}
                  />
                ))}
              </View>
            </TouchPressable>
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
  palette: {
    flexBasis: '30%',
    flexGrow: 1,
    minWidth: 80,
    minHeight: 44,
    gap: 5,
    paddingHorizontal: 6,
  },
  paletteColors: { flexDirection: 'row', gap: 2 },
  previewSwatch: { width: 8, height: 8, borderRadius: 2 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  option: { flex: 1, minWidth: 100 },
});
