import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Channel,
  channels,
  type Diary,
  id,
  isDiaryDate,
  type Publication,
  saveItem,
  shift,
  startOfWeek,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { SectionColumns } from '../ui/SectionColumns';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { BlogIdeas } from './BlogIdeas';
import { PublicationCalendar } from './PublicationCalendar';

const blank = (date: string): Publication => ({
  id: '',
  title: '',
  channel: 'Instagram',
  date,
  published: false,
});

export function Blog({
  data,
  setData,
  today,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
}) {
  const [selected, setSelected] = useState(today);
  const [mode, setMode] = useState<'Неделя' | 'Месяц' | 'Идеи'>('Неделя');
  const [channel, setChannel] = useState<Channel>();
  const [draft, setDraft] = useState(() => blank(today));
  const publications = data.publications ?? [];
  const filtered = publications.filter(
    (item) => !channel || item.channel === channel,
  );
  const monday = startOfWeek(selected);
  const sunday = shift(monday, 6);
  const entries = filtered
    .filter((item) =>
      mode === 'Неделя'
        ? item.date >= monday && item.date <= sunday
        : item.date === selected,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  function select(date: string) {
    setSelected(date);
    setDraft((current) => (current.id ? current : { ...current, date }));
  }

  function savePublication() {
    const item = { ...draft, id: draft.id || id(), title: draft.title.trim() };
    setData((current) => ({
      ...current,
      publications: saveItem(current.publications ?? [], item),
    }));
    setSelected(item.date);
    setChannel(undefined);
    setDraft(blank(item.date));
  }

  return (
    <>
      <SectionHeader
        title="Блог"
        subtitle={`В плане ${publications.filter((item) => !item.published).length} · опубликовано ${publications.filter((item) => item.published).length}`}
      />
      <View style={styles.row}>
        {(['Неделя', 'Месяц', 'Идеи'] as const).map((item) => (
          <Button
            key={item}
            label={item}
            accessibilityLabel={item === 'Неделя' ? 'Неделя публикаций' : item}
            active={mode === item}
            onPress={() => setMode(item)}
          />
        ))}
      </View>
      {mode === 'Идеи' ? (
        <BlogIdeas ideas={data.ideas ?? []} setData={setData} />
      ) : (
        <>
          <View style={styles.row}>
            <Button
              label="Все площадки"
              active={!channel}
              onPress={() => setChannel(undefined)}
            />
            {channels.map((item) => (
              <Button
                key={item}
                label={item}
                active={channel === item}
                onPress={() => setChannel(item)}
              />
            ))}
          </View>
          <SectionColumns
            secondaryFirstOnNarrow={mode === 'Месяц'}
            primary={
              <>
                <Card
                  title={
                    mode === 'Неделя'
                      ? `Публикации с ${monday} по ${sunday}`
                      : `Публикации на ${selected}`
                  }
                >
                  {mode === 'Неделя' && (
                    <View style={styles.row}>
                      <Button
                        label="←"
                        accessibilityLabel="Предыдущая неделя публикаций"
                        onPress={() => select(shift(selected, -7))}
                      />
                      <Button
                        label="Текущая неделя"
                        onPress={() => select(today)}
                      />
                      <Button
                        label="→"
                        accessibilityLabel="Следующая неделя публикаций"
                        onPress={() => select(shift(selected, 7))}
                      />
                    </View>
                  )}
                  {!entries.length && (
                    <Text style={styles.muted}>Публикаций пока нет.</Text>
                  )}
                  {entries.map((item) => (
                    <View key={item.id} style={styles.task}>
                      <Text style={styles.heading}>{item.title}</Text>
                      <Text style={styles.muted}>
                        {item.channel} · {item.date} ·{' '}
                        {item.published ? 'Опубликовано' : 'В плане'}
                      </Text>
                      <View style={styles.row}>
                        <Button
                          label={
                            item.published
                              ? 'Вернуть в план'
                              : 'Отметить опубликованной'
                          }
                          onPress={() => {
                            setData((current) => ({
                              ...current,
                              publications: (current.publications ?? []).map(
                                (entry) =>
                                  entry.id === item.id
                                    ? { ...entry, published: !entry.published }
                                    : entry,
                              ),
                            }));
                            if (draft.id === item.id)
                              setDraft((current) => ({
                                ...current,
                                published: !item.published,
                              }));
                          }}
                        />
                        <Button
                          label="Править"
                          onPress={() => setDraft(item)}
                        />
                        <Button
                          label="Удалить"
                          onPress={() => {
                            setData((current) => ({
                              ...current,
                              publications: (current.publications ?? []).filter(
                                (entry) => entry.id !== item.id,
                              ),
                            }));
                            if (draft.id === item.id) setDraft(blank(selected));
                          }}
                        />
                      </View>
                    </View>
                  ))}
                </Card>
                <Card
                  title={
                    draft.id ? 'Редактирование публикации' : 'Новая публикация'
                  }
                >
                  <TextInput
                    accessibilityLabel="Название публикации"
                    placeholder="Название публикации"
                    style={styles.input}
                    value={draft.title}
                    onChangeText={(title) =>
                      setDraft((current) => ({ ...current, title }))
                    }
                  />
                  <TextInput
                    accessibilityLabel="Дата публикации"
                    placeholder="ГГГГ-ММ-ДД"
                    style={styles.input}
                    value={draft.date}
                    onChangeText={(date) =>
                      setDraft((current) => ({ ...current, date }))
                    }
                  />
                  <View style={styles.row}>
                    {channels.map((item) => (
                      <Button
                        key={item}
                        label={item}
                        accessibilityLabel={`Площадка для публикации — ${item}`}
                        active={draft.channel === item}
                        onPress={() =>
                          setDraft((current) => ({ ...current, channel: item }))
                        }
                      />
                    ))}
                  </View>
                  <View style={styles.row}>
                    <Button
                      label={
                        draft.id
                          ? 'Сохранить публикацию'
                          : 'Добавить публикацию'
                      }
                      active
                      disabled={!draft.title.trim() || !isDiaryDate(draft.date)}
                      onPress={savePublication}
                    />
                    {!!draft.id && (
                      <Button
                        label="Отмена"
                        onPress={() => setDraft(blank(selected))}
                      />
                    )}
                  </View>
                </Card>
              </>
            }
            secondary={
              <PublicationCalendar
                selected={selected}
                publications={filtered}
                select={(date) => {
                  select(date);
                  setMode('Месяц');
                }}
              />
            }
          />
        </>
      )}
    </>
  );
}
