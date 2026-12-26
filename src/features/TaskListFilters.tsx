import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { HouseholdMember } from '../data/household';
import { Checkbox } from '../ui/Checkbox';
import { Button } from '../ui/components';
import { EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

const kinds = [
  { id: 'manual', label: 'Обычное' },
  { id: 'focus', label: 'По таймеру' },
  { id: 'recurring', label: 'Повторяющееся' },
];
export function useKindFilter() {
  return useSelection(kinds.map((kind) => kind.id));
}
export function useAssigneeFilter(ownerId?: string) {
  return useSelection(ownerId ? ['unassigned', ownerId] : ['unassigned']);
}
function useSelection(defaults: string[]) {
  const [selection, setSelection] = useState<readonly string[]>();
  const selected = selection ?? defaults;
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

export function TaskTabs<T extends string>({
  tabs,
  selected,
  onChange,
}: {
  tabs: readonly { value: T; label: string; attention?: boolean }[];
  selected: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={local.tabs}>
      {tabs.map(({ value, label, attention }) => (
        <Button
          key={value}
          label={label}
          icon={attention ? '!' : undefined}
          iconStyle={local.attention}
          labelStyle={local.tabLabel}
          accessibilityLabel={
            attention ? `${label}, есть срочные или повторяющиеся дела` : label
          }
          active={selected === value}
          style={local.tab}
          onPress={() => onChange(value)}
        />
      ))}
    </View>
  );
}

export function TaskListFilters<T extends string>({
  tabs,
  selected,
  onChange,
  members,
  kindFilter,
  filter,
}: {
  tabs: readonly { value: T; label: string }[];
  selected: T;
  onChange: (value: T) => void;
  members: HouseholdMember[];
  kindFilter: ReturnType<typeof useKindFilter>;
  filter: ReturnType<typeof useAssigneeFilter>;
}) {
  const options = [
    { id: 'unassigned', label: 'Без исполнителя' },
    ...members.map((member) => ({
      id: member.owner_id,
      label: member.display_name,
    })),
  ];

  return (
    <View style={local.row}>
      <TaskTabs tabs={tabs} selected={selected} onChange={onChange} />
      <View style={styles.row}>
        {members.length > 0 && (
          <SelectionFilter
            options={options}
            filter={filter}
            title="Фильтр по исполнителю"
            icon="≡"
          />
        )}
        <SelectionFilter
          options={kinds}
          filter={kindFilter}
          title="Фильтр по типу"
          prefix="Тип"
        />
      </View>
    </View>
  );
}
function SelectionFilter({
  options,
  filter,
  title,
  icon,
  prefix,
}: {
  options: { id: string; label: string }[];
  filter: ReturnType<typeof useSelection>;
  title: string;
  icon?: string;
  prefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const active = options.filter((option) => filter.includes(option.id));
  return (
    <>
      <Button
        icon={icon}
        label={prefix ? `${prefix} · ${active.length}` : String(active.length)}
        accessibilityLabel={`${title}, выбрано: ${active.map((option) => option.label).join(', ') || 'ничего'}`}
        active
        onPress={() => setOpen(true)}
      />
      {open && (
        <EditorDialog title={title} onClose={close}>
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
        </EditorDialog>
      )}
    </>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    gap: 2,
    paddingHorizontal: 2,
    backgroundColor: '#EFF2EA',
    borderRadius: 12,
  },
  tab: { paddingHorizontal: 8, maxWidth: '100%', minWidth: 44 },
  tabLabel: { flexShrink: 1 },
  attention: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    backgroundColor: '#D52A3B',
    width: 17,
    height: 17,
    lineHeight: 17,
    textAlign: 'center',
    borderRadius: 9,
    overflow: 'hidden',
  },
});
