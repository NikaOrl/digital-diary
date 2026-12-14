import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { decode, type Diary } from '../../diary';
import {
  clearCloudSession,
  type CloudSession,
  restoreCloudSession,
  sendCode,
  signInWithPassword,
  verifyCode,
} from '../data/supabase';
import { useCloudDiary } from '../data/useCloudDiary';
import { localDiaryKey, useLocalDiary } from '../data/useLocalDiary';
import {
  disableDeviceReminders,
  ReminderSettings,
} from '../features/ReminderSettings';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { DiaryScreen } from './DiaryScreen';

function Login({ onLogin }: { onLogin: (session: CloudSession) => void }) {
  const wide = useWindowDimensions().width >= 920;
  const [passwordMode, setPasswordMode] = useState(true);
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (passwordMode) {
        onLogin(await signInWithPassword(email.trim(), password));
      } else if (sentTo) {
        onLogin(await verifyCode(sentTo, code.trim()));
      } else {
        const address = email.trim();
        await sendCode(address);
        setSentTo(address);
      }
    } catch (failure) {
      setError(
        passwordMode
          ? 'Не удалось войти. Проверь почту и пароль пользователя дневника.'
          : sentTo
            ? 'Не удалось войти. Проверь код или запроси новый.'
            : failure instanceof Error &&
                failure.name !== 'TypeError' &&
                failure.name !== 'AbortError'
              ? failure.message
              : 'Не удалось связаться с Supabase. Проверь подключение и попробуй снова.',
      );
    } finally {
      setBusy(false);
    }
  }

  const valid = sentTo
    ? /^\d{6,10}$/.test(code.trim())
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
      (!passwordMode || !!password);
  function chooseMode(next: boolean) {
    if (next === passwordMode) return;
    setPasswordMode(next);
    setPassword('');
    setSentTo('');
    setCode('');
    setError('');
  }
  return (
    <Card
      title="Вход в дневник"
      style={auth.paper}
      accessory={<Text style={styles.calendarBadge}>☁ ОБЛАЧНЫЙ АККАУНТ</Text>}
    >
      <Text style={styles.smallLabel}>
        Войди, чтобы синхронизировать записи между устройствами.
      </Text>
      <View style={styles.row}>
        <Button
          label="По паролю"
          active={passwordMode}
          disabled={busy}
          style={styles.compactButton}
          onPress={() => chooseMode(true)}
        />
        <Button
          label="По коду из письма"
          active={!passwordMode}
          disabled={busy}
          style={styles.compactButton}
          onPress={() => chooseMode(false)}
        />
      </View>
      <View style={wide ? auth.fieldsWide : styles.group}>
        {sentTo ? (
          <>
            <Text style={styles.muted}>Код отправлен на {sentTo}.</Text>
            <TextInput
              accessibilityLabel="Код из письма"
              style={[styles.input, wide && auth.inputWide]}
              placeholder="Код из письма"
              autoComplete="one-time-code"
              keyboardType="number-pad"
              value={code}
              onChangeText={setCode}
              editable={!busy}
            />
          </>
        ) : (
          <TextInput
            accessibilityLabel="Почта"
            placeholder="Электронная почта"
            style={[styles.input, wide && auth.inputWide]}
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            editable={!busy}
          />
        )}
        {passwordMode && (
          <TextInput
            accessibilityLabel="Пароль"
            placeholder="Пароль"
            style={[styles.input, wide && auth.inputWide]}
            autoComplete="current-password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!busy}
          />
        )}
        <Button
          active
          label={
            busy
              ? 'Подожди…'
              : passwordMode || sentTo
                ? 'Войти'
                : 'Получить код'
          }
          onPress={submit}
          disabled={busy || !valid}
          style={wide ? auth.submitWide : auth.submitMobile}
        />
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={[styles.error, auth.notice]}>
          {error}
        </Text>
      )}
      {sentTo && (
        <Button
          label="Запросить новый код"
          disabled={busy}
          onPress={() => {
            setSentTo('');
            setCode('');
            setError('');
          }}
        />
      )}
    </Card>
  );
}

function AccountDiary({
  session,
  onLogout,
}: {
  session: CloudSession;
  onLogout: () => void;
}) {
  const sync = useCloudDiary(session);
  const [localCopy, setLocalCopy] = useState<Diary>();
  const [importError, setImportError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(localDiaryKey)
      .then((raw) => {
        if (active && raw) setLocalCopy(decode(raw));
      })
      .catch(() => {
        if (active)
          setImportError('Не удалось открыть дневник с этого устройства.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function logout() {
    setSigningOut(true);
    try {
      // Keep any pending changes available when this account signs in again.
      await sync.flush();
      await disableDeviceReminders(session);

      onLogout();
    } catch {
      setSigningOut(false);
    }
  }

  if (sync.draft)
    return (
      <SafeAreaView style={styles.shell}>
        <ScrollView contentContainerStyle={styles.content}>
          <Card title="Две версии дневника">
            <Text style={styles.muted}>
              На другом устройстве уже сохранилась новая версия. Скопируй
              локальные правки ниже, если хочешь сохранить их отдельно.
            </Text>
            <TextInput
              accessibilityLabel="Локальная копия в JSON"
              style={[styles.input, styles.multiline]}
              editable={false}
              multiline
              value={JSON.stringify(sync.draft, null, 2)}
            />
            <Button
              label="Загрузить облачную версию"
              onPress={() => sync.resolveConflict(false)}
            />
            <Button
              label="Заменить облачную версию локальной"
              onPress={() => sync.resolveConflict(true)}
            />
          </Card>
        </ScrollView>
      </SafeAreaView>
    );

  const syncLabel = sync.pending
    ? 'Ожидает синхронизации'
    : sync.error
      ? 'Нет связи'
      : sync.ready
        ? 'Синхронизировано'
        : 'Подключение…';
  return (
    <DiaryScreen
      {...sync}
      session={session}
      ready={sync.ready && !signingOut}
      status={syncLabel}
      account={
        <>
          <Card
            title="Облачный аккаунт"
            style={auth.paper}
            accessory={
              <Button
                label="Выйти"
                style={styles.compactButton}
                onPress={logout}
                disabled={signingOut}
              />
            }
          >
            <Text style={styles.muted}>{session.email}</Text>
            <View style={styles.row}>
              <Text accessibilityLiveRegion="polite" style={styles.syncBadge}>
                ☁ {syncLabel}
              </Text>
            </View>
          </Card>
          <ReminderSettings session={session} />

          {sync.emptyCloud && localCopy && (
            <Card title="Перенос локального дневника">
              <Text style={styles.muted}>
                Скопируй записи с этого устройства в свой аккаунт.
              </Text>
              <Button
                label="Перенести записи"
                active
                onPress={() => sync.setData(() => localCopy)}
              />
            </Card>
          )}
          {sync.emptyCloud && !!importError && (
            <Text style={styles.error}>{importError}</Text>
          )}
        </>
      }
    />
  );
}

function LocalWithLogin({
  onLogin,
}: {
  onLogin: (session: CloudSession) => void;
}) {
  return (
    <DiaryScreen {...useLocalDiary()} account={<Login onLogin={onLogin} />} />
  );
}

const auth = StyleSheet.create({
  paper: { borderColor: '#D7E0CC' },
  fieldsWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  inputWide: { flex: 1, minWidth: 155 },
  submitWide: { minWidth: 108 },
  submitMobile: { alignSelf: 'stretch' },
  notice: { backgroundColor: '#F9E8E7', padding: 9, borderRadius: 8 },
});

export function CloudDiary() {
  const [session, setSession] = useState<CloudSession | null>(null);
  const [status, setStatus] = useState<'restoring' | 'ready' | 'error'>(
    'restoring',
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    restoreCloudSession()
      .then((restored) => {
        if (!active) return;
        setSession(restored);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (status !== 'ready') {
    return (
      <SafeAreaView style={styles.shell}>
        <ScrollView contentContainerStyle={styles.content}>
          <Card title="digital diary">
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {status === 'restoring'
                ? 'Открываю облачный дневник…'
                : 'Не удалось восстановить вход. Проверь подключение.'}
            </Text>
            {status === 'error' && (
              <View style={styles.row}>
                <Button
                  label="Повторить"
                  active
                  onPress={() => {
                    setStatus('restoring');
                    setAttempt((value) => value + 1);
                  }}
                />
                <Button
                  label="Войти заново"
                  onPress={() => {
                    clearCloudSession();
                    setStatus('ready');
                  }}
                />
              </View>
            )}
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return session ? (
    <AccountDiary
      session={session}
      onLogout={() => {
        clearCloudSession();
        setSession(null);
      }}
    />
  ) : (
    <LocalWithLogin onLogin={setSession} />
  );
}
