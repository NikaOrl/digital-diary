import { Text, View } from 'react-native';

import type { HouseholdMember } from '../data/household';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';

export type TaskAssignee = 'personal' | 'unassigned' | string;

export function TaskAssigneePicker({
  members,
  value,
  onChange,
  allowPersonal = false,
}: {
  members: HouseholdMember[];
  value: TaskAssignee;
  onChange: (value: TaskAssignee) => void;
  allowPersonal?: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.smallLabel}>Исполнитель</Text>
      <View style={styles.row}>
        {allowPersonal && (
          <Button
            label="Личное"
            active={value === 'personal'}
            onPress={() => onChange('personal')}
          />
        )}
        <Button
          label="Без исполнителя"
          active={value === 'unassigned'}
          onPress={() => onChange('unassigned')}
        />
        {members.map((member) => (
          <Button
            key={member.owner_id}
            label={member.display_name}
            active={value === member.owner_id}
            onPress={() => onChange(member.owner_id)}
          />
        ))}
      </View>
    </View>
  );
}
