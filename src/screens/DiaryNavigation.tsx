import { ScrollView, Text, View } from 'react-native';

import { type Destination, routeLabel } from '../navigation/routes';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

const groups = [
  {
    label: 'Планирование',
    sections: ['today', 'tasks', 'calendar', 'habits'],
  },
  { label: 'Языки', sections: ['dutch', 'english'] },
  { label: 'Дневник', sections: ['content', 'health', 'rewards', 'account'] },
] as const;
const sections = groups.flatMap((group) => [...group.sections]);
export type Section = (typeof sections)[number];
const mobileDestinations = ['today', 'calendar', 'habits', 'sections'] as const;
const symbols: Record<Destination, string> = {
  today: '☀',
  calendar: '▦',
  tasks: '☷',
  habits: '✓',
  dutch: 'Nl',
  english: 'En',
  content: '✎',
  health: '♡',
  rewards: '☆',
  sections: '⊞',
  account: '↓',
};

export function DiaryNavigation({
  wide,
  current,
  navigate,
  status,
  showAccount,
  signedIn,
}: {
  wide: boolean;
  current: Destination;
  navigate: (section: Destination) => void;
  status: string;
  showAccount: boolean;
  signedIn: boolean;
}) {
  if (wide)
    return (
      <View style={styles.sideNav}>
        <ScrollView contentContainerStyle={styles.sideNavContent}>
          {groups.map((group) => (
            <View key={group.label} style={styles.sideNavGroup}>
              <Text style={styles.sectionLabel}>
                {group.label.toUpperCase()}
              </Text>
              {group.sections.map((section) => {
                const selected = current === section;
                return (
                  <TouchPressable
                    key={section}
                    accessibilityRole="button"
                    accessibilityLabel={routeLabel(section)}
                    accessibilityState={{ selected }}
                    style={[styles.sideNavEntry, selected && styles.active]}
                    onPress={() => navigate(section)}
                  >
                    <Text
                      accessible={false}
                      style={[
                        styles.sideNavLabel,
                        selected && styles.activeLabel,
                      ]}
                    >
                      {symbols[section]}
                    </Text>
                    <Text
                      style={[
                        styles.sideNavLabel,
                        selected && styles.activeLabel,
                      ]}
                    >
                      {routeLabel(section)}
                    </Text>
                  </TouchPressable>
                );
              })}
            </View>
          ))}
          {showAccount ? (
            <TouchPressable
              accessibilityRole="button"
              accessibilityLabel="Облачный аккаунт"
              onPress={() => navigate('account')}
              style={styles.syncBadge}
            >
              <Text style={styles.sideNavLabel}>
                {signedIn ? '☁ Аккаунт' : '☁ Войти в дневник'}
              </Text>
              <Text accessibilityLiveRegion="polite" style={styles.smallLabel}>
                {status}
              </Text>
            </TouchPressable>
          ) : (
            <Text accessibilityLiveRegion="polite" style={styles.syncBadge}>
              {status}
            </Text>
          )}
        </ScrollView>
      </View>
    );

  return (
    <View style={styles.mobileNav}>
      {mobileDestinations.map((section) => {
        const selected =
          current === section ||
          (section === 'sections' &&
            !mobileDestinations.some((destination) => destination === current));
        return (
          <TouchPressable
            key={section}
            accessibilityRole="button"
            accessibilityLabel={routeLabel(section)}
            accessibilityState={{ selected }}
            onPress={() => navigate(section)}
            style={[styles.mobileTab, selected && styles.mobileTabSelected]}
          >
            <Text
              style={[styles.mobileTabIcon, selected && styles.activeLabel]}
              accessible={false}
            >
              {symbols[section]}
            </Text>
            <Text
              style={[styles.mobileTabLabel, selected && styles.activeLabel]}
            >
              {routeLabel(section)}
            </Text>
          </TouchPressable>
        );
      })}
    </View>
  );
}

export function SectionsMenu({
  navigate,
}: {
  navigate: (next: Section) => void;
}) {
  return (
    <Card title="Дневник">
      {sections.map((section) => (
        <TouchPressable
          key={section}
          accessibilityRole="button"
          accessibilityLabel={routeLabel(section)}
          onPress={() => navigate(section)}
          style={styles.menuItem}
        >
          <Text accessible={false} style={styles.mobileTabIcon}>
            {symbols[section]}
          </Text>
          <Text style={styles.menuLabel}>{routeLabel(section)}</Text>
          <Text accessible={false} style={styles.mobileTabIcon}>
            ›
          </Text>
        </TouchPressable>
      ))}
    </Card>
  );
}
