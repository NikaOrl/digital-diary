import type { ReactNode } from 'react';
import {
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { Checkbox } from './Checkbox';
import { Button } from './components';
import { styles } from './styles';

export function TaskRow({
  title,
  checked,
  checkLabel,
  onToggle,
  toggleOnTitle,
  strikeThrough = checked,
  detail,
  badge,
  highlighted,
  reservedBy,
  plannedToday,
  style,
  extraAction,
  onEdit,
  onActions,
}: {
  title: string;
  checked: boolean;
  checkLabel?: string;
  onToggle?: () => void;
  toggleOnTitle?: boolean;
  strikeThrough?: boolean;
  detail?: string;
  badge?: ReactNode;
  highlighted?: boolean;
  reservedBy?: string;
  plannedToday?: boolean;
  style?: StyleProp<ViewStyle>;
  extraAction?: ReactNode;
  onEdit?: () => void;
  onActions?: () => void;
}) {
  const inPlan = Boolean(reservedBy || plannedToday);
  const summary = (
    <View style={local.summary}>
      <Text
        style={[
          styles.taskTitle,
          local.title,
          inPlan && local.reservedTitle,
          strikeThrough && styles.crossed,
        ]}
      >
        {title}
      </Text>
      {(inPlan || badge || detail) && (
        <View style={local.metadata}>
          {inPlan && (
            <TaskRowBadge
              label={
                reservedBy
                  ? `▦ Уже в плане · ${reservedBy}`
                  : '▦ В плане сегодня'
              }
              tone={reservedBy ? 'reserved' : 'planned'}
            />
          )}
          {badge}
          {detail && <Text style={styles.smallLabel}>{detail}</Text>}
        </View>
      )}
    </View>
  );
  return (
    <View
      style={[
        local.row,
        highlighted && local.highlighted,
        inPlan && local.reserved,
        plannedToday && !reservedBy && local.planned,
        style,
      ]}
    >
      {onToggle && toggleOnTitle ? (
        <Checkbox
          label={checkLabel ?? title}
          checked={checked}
          onToggle={onToggle}
          style={local.checkSummary}
        >
          {summary}
        </Checkbox>
      ) : (
        <>
          {onToggle && (
            <Checkbox
              label={checkLabel ?? title}
              checked={checked}
              onToggle={onToggle}
            />
          )}
          {summary}
        </>
      )}
      {extraAction}
      {onEdit && (
        <Button
          icon="✎"
          accessibilityLabel={`Редактировать — ${title}`}
          style={local.control}
          onPress={onEdit}
        />
      )}
      {onActions && (
        <Button
          icon="⋯"
          accessibilityLabel={`Действия — ${title}`}
          style={local.control}
          onPress={onActions}
        />
      )}
    </View>
  );
}

export function TaskRowBadge({
  label,
  tone = 'neutral',
  accessibilityLabel,
}: {
  label: string;
  tone?: 'neutral' | 'lavender' | 'mint' | 'reserved' | 'planned';
  accessibilityLabel?: string;
}) {
  return (
    <Text
      accessibilityLabel={accessibilityLabel}
      style={[
        local.badge,
        tone === 'lavender' && local.lavender,
        tone === 'mint' && local.mint,
        tone === 'reserved' && local.reservedBadge,
        tone === 'planned' && local.plannedBadge,
      ]}
    >
      {label}
    </Text>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E7DC',
    backgroundColor: '#F6F7F1',
  },
  reserved: {
    backgroundColor: '#F1EEE6',
    borderColor: '#DBCDB0',
    borderStartWidth: 4,
    borderStartColor: '#AD792C',
    paddingStart: 3,
  },
  planned: {
    backgroundColor: '#EFF3EA',
    borderColor: '#CADAC5',
    borderStartColor: '#64845E',
  },
  plannedBadge: {
    backgroundColor: '#D6E6CF',
    color: '#304C2C',
    fontWeight: '800',
  },
  reservedTitle: { color: '#64685D' },
  reservedBadge: {
    backgroundColor: '#F0D699',
    color: '#4F3613',
    fontWeight: '800',
  },
  highlighted: { backgroundColor: '#F6EDF7', borderColor: '#E8D7EB' },
  summary: { flex: 1, minWidth: 0, gap: 3 },
  title: {
    flex: 0,
    minWidth: 0,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 21,
  },
  metadata: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  checkSummary: { flex: 1, minWidth: 0, paddingLeft: 7, gap: 12 },
  badge: {
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    color: '#475045',
    backgroundColor: '#E4E9DF',
  },
  lavender: { color: '#673179', backgroundColor: '#ECD9F2' },
  mint: { color: '#225841', backgroundColor: '#CDEBD9' },
  control: {
    alignSelf: 'center',
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    backgroundColor: '#EAEFE5',
  },
});
