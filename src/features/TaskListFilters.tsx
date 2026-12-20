import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { HouseholdMember } from '../data/household';
import { Checkbox } from '../ui/Checkbox';
import { Button } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function useAssigneeFilter(ownerId?: string) {
  const [selection, setSelection] = useState<readonly string[]>();
  const selected =
    selection ?? (ownerId ? ['unassigned', ownerId] : ['unassigned']);
  function toggle(value: string) {
    setSelection((current) => {
      const active = current ?? selected;
      return active.includes(value)
        ? active.filter((id) => id !== value)
        : [...active, value];
    });
  }
  const includes = (assigneeId?: string | null) =>
    selected.includes(assigneeId ?? 'unassigned');
  return { includes, toggle };
}

export function TaskListFilters({
  labels,
  secondary,
  onChange,
  members,
  filter,
}: {
  labels: [string, string];
  secondary: boolean;
  onChange: (value: boolean) => void;
  members: HouseholdMember[];
  filter: ReturnType<typeof useAssigneeFilter>;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const options = [
    { id: 'unassigned', label: 'Без исполнителя' },
    ...members.map((member) => ({
      id: member.owner_id,
      label: member.display_name,
    })),
  ];
  const active = options.filter((option) => filter.includes(option.id));

  return (
    <View style={local.row}>
      <View style={local.tabs}>
        {labels.map((label, index) => (
          <Button
            key={label}
            label={label}
            active={secondary === Boolean(index)}
            style={local.tab}
            onPress={() => onChange(Boolean(index))}
          />
        ))}
      </View>
      {members.length > 0 && (
        <Button
          icon="≡"
          label={String(active.length)}
          accessibilityLabel={`Фильтр по исполнителю, выбрано: ${active.map((option) => option.label).join(', ') || 'никого'}`}
          active
          onPress={() => setOpen(true)}
        />
      )}
      {open && (
        <EditorDialog onClose={close}>
          <DialogPanel title="Фильтр по исполнителю" onClose={close}>
            <View style={styles.group}>
              {options.map((option) => (
                <Checkbox
                  key={option.id}
                  label={option.label}
                  checked={filter.includes(option.id)}
                  onToggle={() => filter.toggle(option.id)}
                >
                  <Text style={styles.buttonLabel}>{option.label}</Text>
                </Checkbox>
              ))}
            </View>
            <Button label="Готово" active onPress={close} />
          </DialogPanel>
        </EditorDialog>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tabs: {
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: 2,
    backgroundColor: '#EFF2EA',
    borderRadius: 12,
  },
  tab: { paddingHorizontal: 8 },
});
