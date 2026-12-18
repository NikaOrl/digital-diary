import { useState } from 'react';
import { Text, View } from 'react-native';

import type { Diary } from '../../../diary';
import { recordTracker } from '../../data/trackers';
import type { UpdateDiary } from '../../data/types';
import { Button } from '../../ui/components';
import { DashboardCard } from '../../ui/DashboardCard';
import { styles } from '../../ui/styles';
import { TrackerChoices } from './TrackerChoices';

export function EndDayWidget({
  data,
  setData,
  today,
  day = today,
  openTrackers,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  day?: string;
  openTrackers: () => void;
}) {
  const trackers = data.trackers ?? [];
  const [cursor, setCursor] = useState<{ day: string; trackerId: string }>();
  const firstUnanswered = trackers.findIndex(
    (tracker) => !tracker.entries[day],
  );
  const selectedIndex =
    cursor?.day === day
      ? trackers.findIndex((tracker) => tracker.id === cursor.trackerId)
      : -1;
  const index = selectedIndex >= 0 ? selectedIndex : firstUnanswered;
  const tracker = trackers[index];

  function goTo(nextIndex: number) {
    const next = trackers[nextIndex];
    setCursor(next ? { day, trackerId: next.id } : undefined);
  }

  return (
    <DashboardCard
      title={day === today ? 'Конец дня' : 'Конец дня (вчера)'}
      accessory={
        tracker && (
          <Text accessibilityLiveRegion="polite" style={styles.smallLabel}>
            Вопрос {index + 1} из {trackers.length}
          </Text>
        )
      }
    >
      {tracker ? (
        <View style={styles.group}>
          <Text style={styles.taskTitle}>{tracker.title}</Text>
          <TrackerChoices
            tracker={tracker}
            day={day}
            onChoice={(optionId) => {
              setData((current) =>
                recordTracker(current, tracker.id, day, today, optionId),
              );
              if (optionId) goTo(index + 1);
            }}
          />
          <View style={styles.row}>
            {trackers.length > 1 && (
              <Button
                icon="‹"
                accessibilityLabel="Предыдущий вопрос"
                disabled={index === 0}
                onPress={() => goTo(index - 1)}
              />
            )}
            {index < trackers.length - 1 ? (
              <Button
                icon="›"
                accessibilityLabel="Следующий вопрос"
                onPress={() => goTo(index + 1)}
              />
            ) : tracker.entries[day] ? (
              <Button label="Готово" onPress={() => goTo(trackers.length)} />
            ) : null}
          </View>
        </View>
      ) : trackers.length ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            Все отметки на сегодня заполнены.
          </Text>
          <Button label="Проверить ответы" onPress={() => goTo(0)} />
        </>
      ) : (
        <Button label="Добавить трекер" onPress={openTrackers} />
      )}
    </DashboardCard>
  );
}
