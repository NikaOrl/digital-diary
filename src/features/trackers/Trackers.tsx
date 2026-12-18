import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import type { Diary } from '../../../diary';
import {
  recordPastRating,
  recordTracker,
  startDayTrackers,
  type Tracker,
} from '../../data/trackers';
import type { UpdateDiary } from '../../data/types';
import { Button, Card } from '../../ui/components';
import { DatePicker } from '../../ui/DatePicker';
import { ItemActionsDialog } from '../../ui/ItemActionsDialog';
import { styles } from '../../ui/styles';
import { TrackerChoices } from './TrackerChoices';
import { TrackerEditor } from './TrackerEditor';
import { TrackerHeatmap } from './TrackerHeatmap';

const dateCaption = new Intl.DateTimeFormat('ru', { dateStyle: 'long' });

export function Trackers({
  data,
  setData,
  today,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
}) {
  const [cellKey, setCellKey] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<Tracker | 'new'>();
  const [deleting, setDeleting] = useState<Tracker>();
  const builtIns = useMemo(() => startDayTrackers(data.days), [data.days]);
  const day = selected ?? today;
  const year = day.slice(0, 4);
  const trackers = [
    ...builtIns.map((tracker) => ({
      tracker,
      builtIn: true as const,
      key: `built-in:${tracker.id}`,
    })),
    ...(data.trackers ?? []).map((tracker) => ({
      tracker,
      builtIn: false as const,
      key: `custom:${tracker.id}`,
    })),
  ];

  function choose(entry: (typeof trackers)[number], optionId?: string) {
    setData((current) =>
      entry.builtIn
        ? recordPastRating(current, entry.tracker.id, day, today, optionId)
        : recordTracker(current, entry.tracker.id, day, today, optionId),
    );
  }

  const datePicker = (
    <DatePicker
      label="Дата отметки"
      value={day}
      today={today}
      minDate="1900-01-01"
      maxDate={today}
      onChange={(date) => {
        setSelected(date);
        setCellKey(undefined);
      }}
    />
  );

  return (
    <>
      <Card
        title="Трекеры за год"
        accessory={
          <Button
            label="Добавить трекер"
            active
            onPress={() => setEditing('new')}
          />
        }
      >
        <View style={styles.row}>
          <Button
            label="‹"
            accessibilityLabel="Предыдущий год"
            onPress={() => setSelected(`${Number(year) - 1}-01-01`)}
            disabled={year <= '1900'}
          />
          <Text style={styles.heading}>{year}</Text>
          <Button
            label="›"
            accessibilityLabel="Следующий год"
            onPress={() => setSelected(`${Number(year) + 1}-01-01`)}
            disabled={year >= today.slice(0, 4)}
          />
          {datePicker}
        </View>
      </Card>
      {trackers.map((entry) => {
        const isSelected = Boolean(
          selected && (!cellKey || cellKey === entry.key),
        );
        const canEdit = isSelected && (!entry.builtIn || day < today);
        return (
          <Card
            key={entry.key}
            title={entry.tracker.title}
            accessory={
              entry.builtIn ? (
                <Text style={styles.smallLabel}>Из «Старта дня»</Text>
              ) : (
                <Button
                  label="Настроить"
                  accessibilityLabel={`Настроить трекер: ${entry.tracker.title}`}
                  onPress={() => setEditing(entry.tracker)}
                />
              )
            }
          >
            <TrackerHeatmap
              tracker={entry.tracker}
              year={year}
              day={isSelected ? day : undefined}
              today={today}
              onSelectDay={(date) => {
                setSelected(date);
                setCellKey(entry.key);
              }}
            />
            {isSelected && (
              <Text style={styles.smallLabel}>
                {dateCaption.format(new Date(`${day}T12:00:00`))}
              </Text>
            )}
            <TrackerChoices
              tracker={entry.tracker}
              day={isSelected ? day : undefined}
              onChoice={
                canEdit ? (optionId) => choose(entry, optionId) : undefined
              }
            />
          </Card>
        );
      })}
      {!!editing && (
        <TrackerEditor
          tracker={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onDelete={
            editing === 'new'
              ? undefined
              : () => {
                  setDeleting(editing);
                  setEditing(undefined);
                }
          }
          onSave={(tracker) => {
            setData((current) => {
              const existing = current.trackers ?? [];
              return {
                ...current,
                trackers:
                  editing === 'new'
                    ? [...existing, tracker]
                    : existing.map((item) =>
                        item.id === tracker.id
                          ? { ...tracker, entries: item.entries }
                          : item,
                      ),
              };
            });
            setEditing(undefined);
          }}
        />
      )}
      {deleting && (
        <ItemActionsDialog
          title="Удалить трекер?"
          item={deleting.title}
          note="Все отметки этого трекера тоже будут удалены."
          onClose={() => setDeleting(undefined)}
          actions={[
            { label: 'Отмена', onPress: () => setDeleting(undefined) },
            {
              label: 'Удалить',
              tone: 'danger',
              onPress: () => {
                setData((current) => ({
                  ...current,
                  trackers: current.trackers?.filter(
                    (tracker) => tracker.id !== deleting.id,
                  ),
                }));
                setDeleting(undefined);
              },
            },
          ]}
        />
      )}
    </>
  );
}
