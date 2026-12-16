import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import type { Diary } from '../../../diary';
import {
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

export function Trackers({
  data,
  setData,
  today,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
}) {
  const [selected, setSelected] = useState<string>();
  const [editing, setEditing] = useState<Tracker | 'new'>();
  const [deleting, setDeleting] = useState<Tracker>();
  const builtIns = useMemo(() => startDayTrackers(data.days), [data.days]);
  const day = selected ?? today;
  const year = day.slice(0, 4);
  const trackers = [
    ...builtIns.map((tracker) => ({
      tracker,
      builtIn: true,
      key: `built-in:${tracker.id}`,
    })),
    ...(data.trackers ?? []).map((tracker) => ({
      tracker,
      builtIn: false,
      key: `custom:${tracker.id}`,
    })),
  ];

  const datePicker = (
    <DatePicker
      label="Дата отметки"
      value={day}
      today={today}
      minDate="1900-01-01"
      maxDate={today}
      onChange={setSelected}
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
      {trackers.map(({ tracker, builtIn, key }) => (
        <Card
          key={key}
          title={tracker.title}
          accessory={
            builtIn ? (
              <Text style={styles.smallLabel}>Из «Старта дня»</Text>
            ) : (
              <Button
                label="Настроить"
                accessibilityLabel={`Настроить трекер: ${tracker.title}`}
                onPress={() => setEditing(tracker)}
              />
            )
          }
        >
          <TrackerHeatmap
            tracker={tracker}
            year={year}
            day={day}
            today={today}
          />
          <TrackerChoices
            tracker={tracker}
            day={day}
            onChoice={
              builtIn
                ? undefined
                : (optionId) =>
                    setData((current) =>
                      recordTracker(current, tracker.id, day, today, optionId),
                    )
            }
          />
        </Card>
      ))}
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
