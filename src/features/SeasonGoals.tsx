import { Text, TextInput, View } from 'react-native';

import { type Diary, id, type SeasonPlan, seasonStart } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const empty: SeasonPlan = { goals: [], later: '' };

export function SeasonGoals({
  date,
  data,
  setData,
  todayOnly = false,
}: {
  date: string;
  data: Diary;
  setData: UpdateDiary;
  todayOnly?: boolean;
}) {
  const key = seasonStart(date);
  const plan = data.seasonPlans?.[key] ?? empty;

  function update(change: (plan: SeasonPlan) => SeasonPlan) {
    setData((current) => ({
      ...current,
      seasonPlans: {
        ...current.seasonPlans,
        [key]: change(current.seasonPlans?.[key] ?? empty),
      },
    }));
  }

  if (todayOnly) {
    const goals = [
      ...new Set(plan.goals.map((goal) => goal.trim()).filter(Boolean)),
    ];
    if (!goals.length) return null;
    return (
      <Card title="Шаги к целям сезона">
        {goals.map((goal) => (
          <View key={goal} style={styles.task}>
            <Text style={styles.muted}>{goal}</Text>
            <Button
              label="В план на сегодня"
              accessibilityLabel={`В план на сегодня — ${goal}`}
              disabled={data.tasks.some(
                (task) => task.date === date && task.title === goal,
              )}
              onPress={() => {
                const task = {
                  id: id(),
                  title: goal,
                  date,
                  time: '',
                  done: false,
                };
                setData((current) =>
                  current.tasks.some(
                    (item) => item.date === date && item.title === goal,
                  )
                    ? current
                    : { ...current, tasks: [...current.tasks, task] },
                );
              }}
            />
          </View>
        ))}
      </Card>
    );
  }

  return (
    <Card title="Цели сезона">
      {[0, 1, 2].map((index) => (
        <TextInput
          key={index}
          accessibilityLabel={`Цель сезона ${index + 1}`}
          placeholder={`Цель ${index + 1}`}
          style={styles.input}
          value={plan.goals[index] ?? ''}
          onChangeText={(goal) =>
            update((previous) => ({
              ...previous,
              goals: Array.from({ length: 3 }, (_, slot) =>
                slot === index ? goal : (previous.goals[slot] ?? ''),
              ),
            }))
          }
        />
      ))}
      <Text style={styles.muted}>Список «Потом»</Text>
      <TextInput
        accessibilityLabel="Список «Потом»"
        multiline
        style={[styles.input, styles.multiline]}
        value={plan.later}
        onChangeText={(later) => update((previous) => ({ ...previous, later }))}
      />
    </Card>
  );
}
