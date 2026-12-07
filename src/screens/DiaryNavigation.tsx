import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Card } from "../ui/components";
import { SectionHeader } from "../ui/SectionHeader";
import { styles } from "../ui/styles";
import type { Destination } from "../navigation/routes";

const groups = [
  {
    label: "Планирование",
    sections: ["Сегодня", "Список дел", "Прошлое", "Привычки"],
  },
  { label: "Языки", sections: ["Нидерландский", "Английский"] },
  { label: "Дневник", sections: ["Контент", "Здоровье", "Награды", "Данные"] },
] as const;
const sections = groups.flatMap((group) => [...group.sections]);
export type Section = (typeof sections)[number];
const mobileDestinations = [
  "Сегодня",
  "Прошлое",
  "Привычки",
  "Разделы",
] as const;
const symbols: Record<Destination, string> = {
  Сегодня: "☀",
  Прошлое: "▦",
  "Список дел": "☷",
  Привычки: "✓",
  Нидерландский: "Nl",
  Английский: "En",
  Контент: "✎",
  Здоровье: "♡",
  Награды: "☆",
  Разделы: "⊞",
  Данные: "↓",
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
          <Text style={styles.brand}>☀ Тихий день</Text>
          {groups.map((group) => (
            <View key={group.label} style={styles.sideNavGroup}>
              <Text style={styles.sectionLabel}>
                {group.label.toUpperCase()}
              </Text>
              {group.sections.map((section) => {
                const selected = current === section;
                return (
                  <Pressable
                    key={section}
                    accessibilityRole="button"
                    accessibilityLabel={section}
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
                      {section}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {showAccount ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Облачный аккаунт"
              onPress={() => navigate("Данные")}
              style={styles.syncBadge}
            >
              <Text style={styles.sideNavLabel}>
                {signedIn ? "☁ Аккаунт" : "☁ Войти в дневник"}
              </Text>
              <Text accessibilityLiveRegion="polite" style={styles.smallLabel}>
                {status}
              </Text>
            </Pressable>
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
          (section === "Разделы" &&
            !mobileDestinations.some((destination) => destination === current));
        return (
          <Pressable
            key={section}
            accessibilityRole="button"
            accessibilityLabel={section}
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
              {section}
            </Text>
          </Pressable>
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
    <>
      <SectionHeader title="Разделы" subtitle="Навигация по дневнику" />
      <Card title="Дневник">
        {sections.map((section) => (
          <Pressable
            key={section}
            accessibilityRole="button"
            accessibilityLabel={section}
            onPress={() => navigate(section)}
            style={styles.menuItem}
          >
            <Text accessible={false} style={styles.mobileTabIcon}>
              {symbols[section]}
            </Text>
            <Text style={styles.menuLabel}>{section}</Text>
            <Text accessible={false} style={styles.mobileTabIcon}>
              ›
            </Text>
          </Pressable>
        ))}
      </Card>
    </>
  );
}
