import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { type ContentChannel, contentChannels, type Diary } from '../../diary';
import { cellKey, createTrip, liveCell } from '../data/content';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { ManualTime } from './ManualTime';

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
  const [selected, setSelected] = useState<{
    tripId: string;
    channel: ContentChannel;
  }>();
  const [note, setNote] = useState('');
  const [manual, setManual] = useState(false);
  const trips = data.trips ?? [];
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
      <SectionHeader
        title="Контент"
        subtitle={`Маршруты, кадры и истории · ${complete} из ${trips.length * 4} готовы`}
      />
      <Card
        title="Журнал поездок"
        journal
        accessory={
          <Button
            label={adding ? 'Закрыть форму' : '+ Поездка'}
            active
            style={styles.compactButton}
            onPress={() => setAdding(!adding)}
          />
        }
      >
        {adding && (
          <View style={[styles.row, local.form]}>
            <TextInput
              accessibilityLabel="Название поездки"
              style={[styles.input, local.grow]}
              placeholder="Название поездки"
              value={title}
              maxLength={80}
              onChangeText={setTitle}
            />
            <Button
              label="Добавить"
              active
              disabled={!title.trim()}
              onPress={() => {
                setData((current) => createTrip(current, title, today));
                setTitle('');
                setAdding(false);
              }}
            />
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
                    local.header,
                    { backgroundColor: colors[index - 1] ?? '#E8EDDF' },
                  ]}
                >
                  <Text accessible={false} style={local.label}>
                    {['⌖', '◈', '◎', '▷', '➤'][index]}
                  </Text>
                  <Text style={local.channel}>{name}</Text>
                </View>
              ))}
            </View>
            {trips.map((trip) => (
              <View key={trip.id} style={local.row}>
                <View style={[local.cell, local.trip]}>
                  <Text numberOfLines={2} style={local.label}>
                    {trip.title}
                  </Text>
                  <Text style={local.small}>{trip.createdOn.slice(5)}</Text>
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
                        accessibilityState={{ checked: !!item?.done }}
                        accessibilityLabel={`${trip.title}, ${channel}`}
                        onPress={() => toggle(key)}
                        style={local.touch}
                      >
                        <Text style={local.label}>
                          {item?.done ? '✿' : '□'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Заметка: ${trip.title}, ${channel}`}
                        onPress={() => {
                          setSelected({ tripId: trip.id, channel });
                          setNote(trip.notes[channel] ?? '');
                          setManual(false);
                        }}
                        style={local.touch}
                      >
                        <Text numberOfLines={1} style={local.small}>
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
        <Text style={local.queue}>
          ✧ Незакрытые ячейки → «Сегодня» по дате добавления. До 5 дел в день.
        </Text>
      </Card>
      {selected && selectedTrip && task && (
        <Card
          title={task.title}
          journal
          style={local.editor}
          accessory={
            <Text style={styles.smallLabel}>
              Добавлено {task.createdOn ?? selectedTrip.createdOn}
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
          category="Контент"
          task={task}
          setData={setData}
          close={() => setManual(false)}
        />
      )}
    </>
  );
}

const local = StyleSheet.create({
  grow: { flex: 1, minWidth: 130 },
  tableScroll: { flexGrow: 1 },
  table: { flex: 1, minWidth: 272, gap: 4 },
  row: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    minWidth: 0,
    borderRadius: 9,
    backgroundColor: '#FCFCF9',
    padding: 3,
    borderWidth: 1,
    borderColor: '#E0E7D7',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 43,
    gap: 2,
  },
  channel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#284829',
    textAlign: 'center',
  },
  form: { borderRadius: 12, padding: 8, backgroundColor: '#EDF4DD' },
  queue: {
    backgroundColor: '#DCEFF1',
    color: '#28525B',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#82B9BC',
    borderStyle: 'dashed',
    padding: 9,
    fontSize: 11,
  },
  editor: { backgroundColor: '#F4F3FA', borderColor: '#CFC1DF' },
  note: {
    backgroundColor: '#F0E9F8',
    borderColor: '#BDA6D2',
    borderStyle: 'dashed',
  },
  trip: { backgroundColor: '#EEF3DF', alignItems: 'flex-start' },
  done: { backgroundColor: '#E6F2CF' },
  selected: { borderColor: '#AC83BD', backgroundColor: '#F1E4F6' },
  label: { fontSize: 12, color: '#284829', fontWeight: '800' },
  small: { fontSize: 9, color: '#465843' },
  touch: { alignItems: 'center', justifyContent: 'center', minHeight: 31 },
});
