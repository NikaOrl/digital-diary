import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { type Diary, type Task, taskCompletion } from '../../../diary';
import { taskDetails } from '../../planning/dayPlan';
import {
  diaryLists,
  listPlanMode,
  taskListId,
  taskSchedule,
} from '../../planning/taskLists';
import { taskUrgency } from '../../planning/taskSelection';
import { EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';
import { taskKindBadges } from '../TaskKindBadge';
import { TaskTabs } from '../TaskListFilters';

const tones = {
  overdue: {
    label: 'Просрочено',
    accent: '#DE4249',
    ink: '#A02235',
  },
  recurring: {
    label: '',
    accent: '#07896F',
    ink: '#006750',
  },
  today: {
    label: 'Сегодня',
    accent: '#DE6A16',
    ink: '#963E07',
  },
  soon: {
    label: 'В течение недели',
    accent: '#E6A10A',
    ink: '#805001',
  },
  normal: {
    label: '',
    accent: '#94B5DE',
    ink: '#435E7C',
  },
};
const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function PlanReplacementDialog({
  data,
  today,
  title,
  replacements,
  emptyMessage,
  error,
  saving,
  onSelect,
  onClose,
}: {
  data: Diary;
  today: string;
  title: string;
  replacements: Task[];
  emptyMessage: string;
  error: string;
  saving: boolean;
  onSelect: (task: Task) => void;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const [selected, setSelected] = useState<string>();
  const tabs = diaryLists(data)
    .filter((list) => listPlanMode(list, today) !== 'off')
    .map((list) => ({ value: `list:${list.id}`, label: list.title }));
  tabs.push({ value: 'content', label: 'Контент' });
  const group = (task: Task) =>
    task.source?.kind === 'content'
      ? 'content'
      : `list:${taskListId(data, task)}`;
  const available = new Set(replacements.map(group));
  const attention = new Set(
    replacements
      .filter((task) => taskUrgency(data, task, today) !== 'normal')
      .map(group),
  );
  const active =
    tabs.find((tab) => tab.value === selected)?.value ??
    tabs.find((tab) => available.has(tab.value))?.value ??
    tabs[0].value;
  const visible = replacements.filter((task) => group(task) === active);
  return (
    <EditorDialog
      pending={saving}
      journal
      title="Заменить дело"
      onClose={onClose}
    >
      <Text style={styles.muted}>Вместо «{title}»</Text>
      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <TaskTabs
        tabs={tabs.map((tab) => ({
          ...tab,
          attention: attention.has(tab.value),
        }))}
        selected={active}
        onChange={setSelected}
      />
      <ScrollView
        key={active}
        nestedScrollEnabled
        style={{
          height: Math.min(440, Math.max(145, height * 0.48)),
          flexGrow: 0,
        }}
        contentContainerStyle={styles.group}
      >
        {!visible.length && <Text style={styles.muted}>{emptyMessage}</Text>}

        {visible.map((task) => {
          const completion = taskCompletion(task);
          const urgency = taskUrgency(data, task, today);
          const kind = urgency === 'recurring' ? 'recurring' : completion.kind;
          const tone = tones[urgency];
          const card = kind === 'focus' ? tones.recurring : tone;
          const detailColor = urgency === 'normal' ? card.ink : tone.ink;
          const schedule = taskSchedule(data, task);
          const date = schedule?.date;
          const timing = date
            ? dateFormat.format(new Date(`${date}T12:00:00`))
            : undefined;
          const details = [
            taskKindBadges[kind].label,
            tone.label,
            timing && urgency !== 'today'
              ? schedule?.kind === 'date'
                ? timing
                : `до ${timing}`
              : undefined,
            urgency === 'normal' &&
              !date &&
              completion.kind !== 'focus' &&
              taskDetails(task, schedule),
            completion.kind === 'focus' && `${completion.minutes} мин`,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <TouchPressable
              key={task.id}
              accessibilityRole="button"
              accessibilityLabel={`Заменить на «${task.title}», ${details}`}
              disabled={saving}
              onPress={() => onSelect(task)}
              style={({ pressed }) => [
                local.replacement,
                {
                  borderLeftColor: card.accent,
                },
                (pressed || saving) && styles.disabled,
              ]}
            >
              <View style={local.copy}>
                <Text style={[styles.taskTitle, local.title]}>
                  {task.title}
                </Text>
                <Text
                  style={[
                    styles.smallLabel,
                    local.detail,
                    { color: detailColor },
                  ]}
                >
                  {details}
                </Text>
              </View>
              <Text
                accessible={false}
                style={[local.arrow, { color: card.ink }]}
              >
                ›
              </Text>
            </TouchPressable>
          );
        })}
      </ScrollView>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { flex: 0, fontWeight: '600', lineHeight: 20 },
  detail: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  arrow: { fontSize: 24, lineHeight: 28 },
  replacement: {
    backgroundColor: '#F5F5EF',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    borderLeftWidth: 4,
  },
});
