import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  type ContentChannel,
  contentChannels,
  type Diary,
  isDiaryDate,
  type Trip,
} from '../../diary';
import { cellKey, createTrip, liveCell, tripDateOf } from '../data/content';
import { focusTotalsByTask, taskFocusEntries } from '../data/focusHistory';
import { focusReference } from '../data/focusReference';
import type { UpdateDiary } from '../data/types';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { PublicationDetails } from './PublicationDetails';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const formatTripDate = (trip: Trip) =>
  dateFormat.format(new Date(`${tripDateOf(trip)}T12:00:00`));
const channelColors: Record<ContentChannel, string> = {
  Polarsteps: '#D8E9A9',
  Instagram: '#DEC7F2',
  Видео: '#F1E4F6',
  Телеграм: '#C3E9EB',
};

export function Content({
  data,
  setData,
  today,
  timerBusy,
  openTimer,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  timerBusy: boolean;
  openTimer: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [tripDate, setTripDate] = useState(today);
  const [editingDate, setEditingDate] = useState<{
    id: string;
    date: string;
  }>();
  const [selected, setSelected] = useState<{
    tripId: string;
    channel: ContentChannel;
  }>();
  const { width } = useWindowDimensions();
  const compact = width < 1000;
  const trips = [...(data.trips ?? [])].sort((left, right) =>
    tripDateOf(left).localeCompare(tripDateOf(right)),
  );
  const dateEditTrip = trips.find((trip) => trip.id === editingDate?.id);
  const selectedTrip = trips.find((trip) => trip.id === selected?.tripId);
  const task =
    selected && liveCell(data, cellKey(selected.tripId, selected.channel));
  const focusTotals = focusTotalsByTask(data);
  const focusEntries = task ? taskFocusEntries(data, task) : [];
  const complete = trips.reduce(
    (sum, trip) =>
      sum +
      contentChannels.filter(
        (channel) => liveCell(data, cellKey(trip.id, channel))?.done,
      ).length,
    0,
  );
  function saveNote(note: string) {
    if (!selected) return;
    setData((current) => ({
      ...current,
      trips: current.trips?.map((trip) =>
        trip.id === selected.tripId
          ? { ...trip, notes: { ...trip.notes, [selected.channel]: note } }
          : trip,
      ),
    }));
  }

  function toggle(key: string) {
    setData((current) => {
      const task = liveCell(current, key);
      if (!task) return current;
      return {
        ...current,
        tasks: current.tasks.map((item) =>
          item.id === task.id
            ? {
                ...item,
                done: !item.done,
                completedOn: item.done ? undefined : today,
                ...(!task.done && task.date < today && task.inPlan === false
                  ? { date: today }
                  : {}),
              }
            : item,
        ),
      };
    });
  }
  return (
    <>
      <Card
        title="Журнал поездок"
        accessory={
          <Button
            label={adding ? 'Закрыть форму' : '+ Поездка'}
            active
            style={styles.compactButton}
            onPress={() => {
              setEditingDate(undefined);
              setAdding(!adding);
            }}
          />
        }
      >
        <Text style={styles.muted}>
          Готово {complete} из {trips.length * 4}
        </Text>
        {adding && (
          <View style={[styles.group, local.form]}>
            <TextInput
              accessibilityLabel="Название поездки"
              style={styles.input}
              placeholder="Название поездки"
              value={title}
              maxLength={80}
              onChangeText={setTitle}
            />
            <Text style={styles.smallLabel}>Дата поездки</Text>
            <DatePicker
              label="Дата поездки"
              value={tripDate}
              today={today}
              onChange={setTripDate}
            />
            <Button
              label="Добавить"
              active
              disabled={!title.trim() || !isDiaryDate(tripDate)}
              onPress={() => {
                setData((current) =>
                  createTrip(current, title, today, tripDate),
                );
                setTitle('');
                setTripDate(today);
                setAdding(false);
              }}
            />
          </View>
        )}
        {editingDate && dateEditTrip && (
          <View style={[styles.group, local.form]}>
            <Text style={styles.journalHeading}>{dateEditTrip.title}</Text>
            <Text style={styles.smallLabel}>Дата поездки</Text>
            <DatePicker
              label="Дата поездки"
              key={editingDate.id}
              value={editingDate.date}
              today={today}
              onChange={(date) => setEditingDate({ ...editingDate, date })}
            />
            <View style={styles.row}>
              <Button
                label="Сохранить дату"
                active
                disabled={!isDiaryDate(editingDate.date)}
                onPress={() => {
                  setData((current) => ({
                    ...current,
                    trips: current.trips?.map((trip) =>
                      trip.id === editingDate.id
                        ? { ...trip, tripDate: editingDate.date }
                        : trip,
                    ),
                  }));
                  setEditingDate(undefined);
                }}
              />
              <Button
                label="Отмена"
                onPress={() => setEditingDate(undefined)}
              />
            </View>
          </View>
        )}
        {!!trips.length && (
          <View style={local.table}>
            {!compact && (
              <View style={local.row}>
                {(['Поездка', ...contentChannels] as const).map((name) => (
                  <Text
                    key={name}
                    style={[
                      styles.smallLabel,
                      local.header,
                      name === 'Поездка' && local.tripColumn,
                      {
                        backgroundColor:
                          name === 'Поездка' ? '#E8EDDF' : channelColors[name],
                      },
                    ]}
                  >
                    {name}
                  </Text>
                ))}
              </View>
            )}
            {trips.map((trip) => (
              <View key={trip.id} style={compact ? local.tripGroup : local.row}>
                <View style={[!compact && local.tripColumn, local.trip]}>
                  <Text style={local.tripTitle}>{trip.title}</Text>
                  <TouchPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Изменить дату поездки: ${trip.title}`}
                    style={local.tripDate}
                    onPress={() => {
                      setAdding(false);
                      setEditingDate({ id: trip.id, date: tripDateOf(trip) });
                    }}
                  >
                    <Text style={local.dateLabel}>{formatTripDate(trip)}</Text>
                  </TouchPressable>
                </View>
                <View style={compact ? local.channelGrid : local.channelRow}>
                  {contentChannels.map((channel) => {
                    const key = cellKey(trip.id, channel);
                    const item = liveCell(data, key);
                    const minutes = item
                      ? focusTotals.get(focusReference(item.id, item))
                      : undefined;
                    return (
                      <View
                        key={key}
                        style={[
                          local.cell,
                          compact && local.gridCell,
                          item?.done && local.done,
                        ]}
                      >
                        <Checkbox
                          checked={Boolean(item?.done)}
                          label={`Готово: ${trip.title}, ${channel}`}
                          onToggle={() => toggle(key)}
                        />
                        <TouchPressable
                          accessibilityRole="button"
                          accessibilityLabel={`Открыть публикацию: ${trip.title}, ${channel}`}
                          disabled={!item}
                          style={local.publication}
                          onPress={() =>
                            setSelected({ tripId: trip.id, channel })
                          }
                        >
                          <View style={local.publicationText}>
                            <Text
                              numberOfLines={1}
                              style={[
                                local.publicationTitle,
                                compact && local.channelBadge,
                                compact && {
                                  backgroundColor: channelColors[channel],
                                },
                              ]}
                            >
                              {compact ? channel : 'Открыть'}
                            </Text>
                            {minutes ? (
                              <Text style={styles.smallLabel}>
                                {minutes} мин
                              </Text>
                            ) : null}
                            {trip.notes[channel] && (
                              <Text numberOfLines={1} style={styles.smallLabel}>
                                {trip.notes[channel]}
                              </Text>
                            )}
                          </View>
                          <Text accessible={false} style={local.chevron}>
                            ›
                          </Text>
                        </TouchPressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}
        {!trips.length && (
          <Text style={styles.muted}>
            Добавь поездку, чтобы открыть четыре публикации.
          </Text>
        )}
      </Card>
      {selected && selectedTrip && task && (
        <PublicationDetails
          key={cellKey(selected.tripId, selected.channel)}
          task={task}
          note={selectedTrip.notes[selected.channel] ?? ''}
          entries={focusEntries}
          today={today}
          timerBusy={timerBusy}
          setData={setData}
          saveNote={saveNote}
          openTimer={() => openTimer(task.id)}
          close={() => setSelected(undefined)}
        />
      )}
    </>
  );
}

const local = StyleSheet.create({
  table: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  header: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 8,
    borderRadius: 9,
    fontWeight: '700',
  },
  tripGroup: {
    gap: 6,
    padding: 8,
    backgroundColor: '#F1F4EC',
    borderRadius: 12,
  },
  tripColumn: { flexBasis: 146, flexGrow: 0 },
  trip: { justifyContent: 'center', paddingHorizontal: 8 },
  tripTitle: { fontSize: 16, fontWeight: '700', color: '#243321' },
  tripDate: {
    minHeight: 44,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  dateLabel: {
    fontSize: 13,
    color: '#465843',
    textDecorationLine: 'underline',
  },
  channelRow: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 8 },
  channelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E7D7',
    backgroundColor: '#FCFCF9',
  },
  gridCell: { flexBasis: '46%', minHeight: 64 },
  done: { backgroundColor: '#EFF5E4' },
  publication: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 7,
    paddingVertical: 3,
  },
  publicationText: { flex: 1, minWidth: 0 },
  publicationTitle: { fontSize: 14, fontWeight: '700', color: '#284829' },
  channelBadge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  chevron: { fontSize: 19, color: '#465843' },
  form: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#F1F4EC',
  },
});
