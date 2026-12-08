import { useState } from 'react';
import { Text, View } from 'react-native';

import { calendarError, useCalendarMonth } from '../data/googleCalendar';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

type Connection = NonNullable<
  ReturnType<typeof useCalendarMonth>['connection']
>;
type Selection = Awaited<ReturnType<Connection['loadSelection']>>;

function CalendarSelection({ connection }: { connection: Connection }) {
  const [selection, setSelection] = useState<Selection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function edit() {
    setBusy(true);
    setError('');
    try {
      setSelection(await connection.loadSelection());
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function save(draft: Selection) {
    setBusy(true);
    setError('');
    try {
      await connection.saveSelection(draft.connectionId, draft.selected);
      setSelection(undefined);
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.group}>
      {selection ? (
        <>
          {selection.calendars.map((item) => {
            const active = selection.selected.includes(item.id);
            return (
              <Button
                key={item.id}
                label={item.title}
                active={active}
                disabled={busy || (!active && selection.selected.length >= 12)}
                onPress={() =>
                  setSelection({
                    ...selection,
                    selected: active
                      ? selection.selected.filter((id) => id !== item.id)
                      : [...selection.selected, item.id],
                  })
                }
              />
            );
          })}
          <View style={styles.row}>
            <Button
              label="Сохранить календари"
              active
              disabled={busy}
              onPress={() => void save(selection)}
            />
            <Button
              label="Отмена"
              disabled={busy}
              onPress={() => {
                setSelection(undefined);
                setError('');
              }}
            />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <Button
            label="Выбрать календари"
            disabled={busy}
            onPress={() => void edit()}
          />
          <Button label="Обновить" onPress={connection.refresh} />
          <Button
            label="Отключить"
            disabled={connection.busy}
            onPress={() => void connection.disconnect()}
          />
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

export function CalendarSettings({ today }: { today: string }) {
  const { connection, loading, error, needsReconnect } =
    useCalendarMonth(today);
  const message = connection?.error || error;

  function controls() {
    if (!connection?.signedIn) {
      return (
        <Text style={styles.muted}>
          Войди в облачный аккаунт дневника, чтобы подключить календарь.
        </Text>
      );
    }
    if (connection.availability === 'checking') {
      return <Text style={styles.muted}>Проверяю подключение…</Text>;
    }
    if (connection.availability === 'unavailable') {
      return (
        <Text style={styles.muted}>
          Сервер Google Календаря ещё не настроен.
        </Text>
      );
    }
    if (connection.pending) {
      return (
        <>
          <View style={styles.row}>
            <Button
              label="Открыть Google и дать доступ"
              active
              disabled={connection.busy}
              onPress={connection.openConsent}
            />
            <Button
              label="Получить новую ссылку"
              disabled={connection.busy}
              onPress={() => void connection.start()}
            />
          </View>
          <Text style={styles.muted}>
            После подтверждения вернись в дневник.
          </Text>
        </>
      );
    }
    if (!connection.status.connected || needsReconnect) {
      return (
        <Button
          label={
            needsReconnect ? 'Подключить снова' : 'Подключить Google Календарь'
          }
          active
          disabled={connection.busy}
          onPress={() => void connection.start()}
        />
      );
    }
    return (
      <>
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {loading ? 'Обновляю события…' : 'Google Календарь подключён.'}
        </Text>
        <Button
          label="Переподключить Google Календарь"
          disabled={connection.busy}
          onPress={() => void connection.start()}
        />
        <CalendarSelection
          key={connection.status.connectionId}
          connection={connection}
        />
      </>
    );
  }

  return (
    <Card title="Настройки календаря" journal>
      {controls()}
      {!!message && (
        <Text accessibilityRole="alert" style={styles.error}>
          {message}
        </Text>
      )}
    </Card>
  );
}
