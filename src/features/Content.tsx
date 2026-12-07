import { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { ManualTime } from './ManualTime';
import { TripDateField } from './TripDateField';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const formatTripDate = (trip: Trip) =>
  dateFormat.format(new Date(`${tripDateOf(trip)}T12:00:00`));
const colors = ['#D8E9A9', '#DEC7F2', '#F1E4F6', '#C3E9EB'];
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
  const [note, setNote] = useState('');
  const [manual, setManual] = useState(false);
  const trips = [...(data.trips ?? [])].sort((left, right) =>
    tripDateOf(left).localeCompare(tripDateOf(right)),
  );
  const dateEditTrip = trips.find((trip) => trip.id === editingDate?.id);
  const selectedTrip = trips.find((trip) => trip.id === selected?.tripId);
  const task =
    selected && liveCell(data, cellKey(selected.tripId, selected.channel));
  const complete = trips.reduce(
    (sum, trip) =>
      sum +
      contentChannels.filter(
        (channel) => liveCell(data, cellKey(trip.id, channel))?.done,
      ).length,
    0,
  );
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
        journal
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
            <TripDateField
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
            <TripDateField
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
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={local.tableScroll}
        >
          <View style={local.table}>
            <View style={local.row}>
              {['Поездка', ...contentChannels].map((name, index) => (
                <View
                  key={name}
                  style={[
                    local.cell,
                    index === 0 && local.tripColumn,
                    local.header,
                    { backgroundColor: colors[index - 1] ?? '#E8EDDF' },
                  ]}
                >
                  <Text accessible={false} style={local.label}>
                    {['⌖', '◈', '◎', '▷', '➤'][index]}
                  </Text>
                  <Text style={[styles.heading, local.channel]}>{name}</Text>
                </View>
              ))}
            </View>
            {trips.map((trip) => (
              <View key={trip.id} style={local.row}>
                <View style={[local.cell, local.tripColumn, local.trip]}>
                  <Text numberOfLines={2} style={[styles.heading, local.label]}>
                    {trip.title}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Изменить дату поездки: ${trip.title}`}
                    style={local.tripDate}
                    onPress={() => {
                      setAdding(false);
                      setEditingDate({ id: trip.id, date: tripDateOf(trip) });
                    }}
                  >
                    <Text style={[styles.muted, local.dateLabel]}>
                      {formatTripDate(trip)}
                    </Text>
                  </Pressable>
                </View>
                {contentChannels.map((channel) => {
                  const key = cellKey(trip.id, channel);
                  const item = liveCell(data, key);
                  const active =
                    selected?.tripId === trip.id &&
                    selected.channel === channel;
                  return (
                    <View
                      key={key}
                      style={[
                        local.cell,
                        item?.done && local.done,
                        active && local.selected,
                      ]}
                    >
                      <Pressable
                        accessibilityRole="checkbox"
                        aria-checked={!!item?.done}
                        accessibilityLabel={`${trip.title}, ${channel}`}
                        onPress={() => toggle(key)}
                        {...(Platform.OS === 'web' && {
                          onKeyDown: (event: React.KeyboardEvent) => {
                            if (event.key !== ' ') return;
                            event.preventDefault();
                            if (!event.repeat) toggle(key);
                          },
                        })}
                        style={local.checkTarget}
                      >
                        <View
                          aria-hidden
                          style={[
                            local.checkBox,
                            item?.done && local.checkBoxDone,
                          ]}
                        >
                          {item?.done && <View style={local.checkMark} />}
                        </View>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Заметка: ${trip.title}, ${channel}`}
                        onPress={() => {
                          setSelected({ tripId: trip.id, channel });
                          setNote(trip.notes[channel] ?? '');
                          setManual(false);
                        }}
                        style={local.noteTarget}
                      >
                        <Text
                          numberOfLines={1}
                          style={[styles.muted, local.small]}
                        >
                          {trip.notes[channel] || '+ Заметка'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
        {!trips.length && (
          <Text style={styles.muted}>
            Добавь поездку, чтобы открыть четыре публикации.
          </Text>
        )}
        <Text style={[styles.muted, local.queue]}>
          В «Сегодня» попадает одна публикация из очереди. Таймер засчитывает
          работу за день, а готовую публикацию отмечай здесь.
        </Text>
      </Card>
      {selected && selectedTrip && task && (
        <Card
          title={task.title}
          journal
          style={local.editor}
          accessory={
            <Text style={styles.smallLabel}>
              Поездка {formatTripDate(selectedTrip)}
            </Text>
          }
        >
          <Text style={styles.sectionLabel}>ЗАМЕТКА НА ПОЛЯХ</Text>
          <TextInput
            style={[styles.input, local.note]}
            accessibilityLabel="Микро-заметка"
            placeholder="Заметка на полях"
            maxLength={240}
            value={note}
            onChangeText={setNote}
          />
          <View style={styles.row}>
            <Button
              label="Таймер"
              active
              disabled={task.done || timerBusy}
              onPress={() => openTimer(task.id)}
            />
            <Button
              label={task.done ? 'Снять отметку' : 'Готово'}
              onPress={() => toggle(cellKey(selected.tripId, selected.channel))}
            />
            <Button
              label="Сохранить заметку"
              onPress={() =>
                setData((current) => ({
                  ...current,
                  trips: current.trips?.map((trip) =>
                    trip.id === selected.tripId
                      ? {
                          ...trip,
                          notes: {
                            ...trip.notes,
                            [selected.channel]: note.trim(),
                          },
                        }
                      : trip,
                  ),
                }))
              }
            />
            <Button label="Внести время" onPress={() => setManual(!manual)} />
          </View>
        </Card>
      )}
      {manual && task && (
        <ManualTime
          key={task.id}
          today={today}
          category="content"
          task={task}
          setData={setData}
          close={() => setManual(false)}
        />
      )}
    </>
  );
}

const local = StyleSheet.create({
  tableScroll: { flexGrow: 1 },
  table: { flex: 1, minWidth: 640, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  cell: {
    flex: 1,
    minWidth: 0,
    borderRadius: 9,
    backgroundColor: '#FCFCF9',
    padding: 8,
    borderWidth: 1,
    borderColor: '#E0E7D7',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    gap: 2,
  },
  channel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#284829',
    textAlign: 'center',
  },
  form: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#EDF4DD',
  },
  queue: {
    backgroundColor: '#DCEFF1',
    color: '#28525B',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#82B9BC',
    borderStyle: 'dashed',
    padding: 9,
    fontSize: 14,
    lineHeight: 20,
  },
  editor: { backgroundColor: '#F4F3FA', borderColor: '#CFC1DF' },
  note: {
    backgroundColor: '#F0E9F8',
    borderColor: '#BDA6D2',
    borderStyle: 'dashed',
  },
  trip: { backgroundColor: '#EEF3DF', alignItems: 'flex-start' },
  done: { backgroundColor: '#EFF5E4' },
  selected: { borderColor: '#AC83BD', backgroundColor: '#F1E4F6' },
  tripColumn: { flex: 1.45 },
  label: { fontSize: 16, color: '#284829', fontWeight: '800' },
  small: { fontSize: 13, color: '#465843' },
  dateLabel: {
    fontSize: 14,
    color: '#465843',
    textDecorationLine: 'underline',
  },
  tripDate: { minHeight: 44, justifyContent: 'center' },
  checkTarget: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  checkBox: {
    width: 36,
    height: 36,
    borderWidth: 2,
    borderRadius: 9,
    borderColor: '#55714C',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxDone: {
    backgroundColor: '#31572B',
    borderColor: '#31572B',
  },
  checkMark: {
    width: 10,
    height: 18,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderColor: '#FFFFFF',
    marginTop: -4,
    transform: [{ rotate: '45deg' }],
  },
  noteTarget: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderTopWidth: 1,
    borderColor: '#DBE6D6',
  },
});
