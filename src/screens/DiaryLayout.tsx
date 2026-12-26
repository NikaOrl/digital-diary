import type { ReactNode } from 'react';
import { Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UpdateBanner } from '../features/UpdateBanner';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import { type Destination, routeLabel } from '../navigation/routes';
import { SectionScrollView } from '../navigation/SectionScrollView';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { DiaryNavigation } from './DiaryNavigation';

const headings: Record<Destination, { title?: string; subtitle: string }> = {
  today: { subtitle: 'Ежедневник' },
  tasks: { subtitle: 'Выбери, что попадёт в план на день' },
  calendar: { subtitle: 'Планы, события и записи по дням' },
  trackers: { subtitle: 'Год в цвете' },
  habits: { subtitle: 'Твой ритм и отметки' },
  dutch: { subtitle: 'Словарь и занятия на 20 минут' },
  english: { subtitle: 'Словарь и занятия на 20 минут' },
  content: { subtitle: 'Маршруты, кадры и истории' },
  health: { subtitle: 'Самочувствие, цикл и тренировки' },
  rewards: { subtitle: 'Награды за неделю, месяц и год' },
  account: {
    title: 'Аккаунт и данные',
    subtitle: 'Синхронизация и резервная копия',
  },
  sections: { subtitle: 'Навигация по дневнику' },
};

type DiaryLayoutProps = {
  children: ReactNode;
  headerActions?: ReactNode;
  wide: boolean;
  ready: boolean;
  canUpdate: boolean;
  status: string;
  showAccount: boolean;
  signedIn: boolean;
  todaySubtitle: string;
};

export function DiaryLayout({
  children,
  headerActions,
  wide,
  ready,
  canUpdate,
  status,
  showAccount,
  signedIn,
  todaySubtitle,
}: DiaryLayoutProps) {
  const { destination, navigate } = useDiaryRouter();
  const showAssistant = Platform.OS === 'web' && Boolean(headerActions);
  const heading = headings[destination];
  const subtitle = destination === 'today' ? todaySubtitle : heading.subtitle;
  const navigation = (
    <DiaryNavigation
      wide={wide}
      current={destination}
      navigate={navigate}
      status={status}
      showAccount={showAccount}
      signedIn={signedIn}
    />
  );
  const frameStyle = [layout.frame, wide && layout.frameWide];

  return (
    <SafeAreaView style={styles.shell}>
      <StatusBar barStyle="dark-content" />
      <View style={[layout.workspace, wide && layout.workspaceWide]}>
        {wide && navigation}
        <View style={layout.page}>
          <View nativeID="diary-page-header">
            <View
              style={[
                ...frameStyle,
                layout.headerFrame,
                wide && layout.headerFrameWide,
              ]}
            >
              <SectionHeader
                section={destination}
                title={heading.title ?? routeLabel(destination)}
                subtitle={
                  !wide && !showAccount && destination !== 'today'
                    ? `${subtitle} · ${status}`
                    : subtitle
                }
                hideStamp={showAssistant && !wide}
                action={
                  showAssistant
                    ? headerActions
                    : !wide &&
                      showAccount &&
                      destination !== 'account' && (
                        <TouchPressable
                          accessibilityRole="button"
                          accessibilityLabel="Облачный аккаунт"
                          accessibilityHint={
                            signedIn
                              ? 'Открывает настройки аккаунта'
                              : 'Открывает форму входа'
                          }
                          onPress={() => navigate('account')}
                          style={layout.account}
                        >
                          <Text
                            accessible={false}
                            aria-hidden
                            style={styles.sideNavLabel}
                          >
                            ☁
                          </Text>
                        </TouchPressable>
                      )
                }
              />
            </View>
          </View>
          <UpdateBanner canUpdate={canUpdate} />
          <SectionScrollView
            key={destination}
            destination={destination}
            ready={ready}
            style={layout.scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              ...frameStyle,
              layout.body,
              destination === 'today' && layout.todayBody,
            ]}
          >
            {children}
          </SectionScrollView>
        </View>
      </View>
      {!wide && navigation}
    </SafeAreaView>
  );
}

const layout = StyleSheet.create({
  workspace: { flex: 1, minHeight: 0 },
  workspaceWide: {
    flexDirection: 'row',
    maxWidth: 1472,
    width: '100%',
    alignSelf: 'center',
  },
  page: { flex: 1, minWidth: 0, minHeight: 0 },
  frame: {
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  frameWide: { paddingLeft: 20, paddingRight: 24 },
  headerFrame: { paddingTop: 12 },
  headerFrameWide: { paddingTop: 24 },
  todayBody: { paddingTop: 8, paddingBottom: 8, gap: 8 },
  account: {
    width: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#FFFEFA',
  },
  scroll: { flex: 1, minHeight: 0 },
  body: { paddingTop: 14, paddingBottom: 24, gap: 16 },
});
