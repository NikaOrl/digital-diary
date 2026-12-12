import { StyleSheet, Text, View } from 'react-native';

import { type HabitIcon, habitIcons } from '../../diary';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { HabitBadge, habitIconLabel, habitTint } from '../ui/HabitBadge';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

export function HabitIconPicker({
  selected,
  onSelect,
  close,
}: {
  selected: HabitIcon;
  onSelect: (icon: HabitIcon) => void;
  close: () => void;
}) {
  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal title="Иконка привычки" onClose={close}>
        <View style={local.grid}>
          {habitIcons.map((icon) => (
            <TouchPressable
              key={icon}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === icon }}
              accessibilityLabel={habitIconLabel(icon)}
              style={[
                local.option,
                { backgroundColor: habitTint(icon) },
                selected === icon && local.selected,
              ]}
              onPress={() => onSelect(icon)}
            >
              <HabitBadge icon={icon} />
              <Text style={[styles.smallLabel, local.label]}>
                {habitIconLabel(icon)}
              </Text>
            </TouchPressable>
          ))}
        </View>
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    flexBasis: 84,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 3,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: '#DFE5D9',
  },
  selected: { borderColor: '#537746' },
  label: { textAlign: 'center' },
});
