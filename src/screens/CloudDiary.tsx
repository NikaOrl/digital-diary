import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { decode, type Diary } from "../../diary";
import { sendCode, signInWithPassword, verifyCode, type CloudSession } from "../data/supabase";
import { useCloudDiary } from "../data/useCloudDiary";
import { localDiaryKey, useLocalDiary } from "../data/useLocalDiary";
import { Button, Card } from "../ui/components";
import { styles } from "../ui/styles";
import { DiaryScreen } from "./DiaryScreen";

function Login({ onLogin }: { onLogin: (session: CloudSession) => void }) {
  const [passwordMode, setPasswordMode] = useState(true);
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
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
          ? "Не удалось войти. Проверь почту и пароль пользователя дневника."
          : sentTo
          ? "Не удалось войти. Проверь код или запроси новый."
          : failure instanceof Error && failure.name !== "TypeError" && failure.name !== "AbortError"
            ? failure.message
            : "Не удалось связаться с Supabase. Проверь подключение и попробуй снова.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Вход в дневник">
      {sentTo ? (
        <>
          <Text style={styles.muted}>Введи код из письма на {sentTo}.</Text>
          <TextInput
            accessibilityLabel="Код из письма"
            style={styles.input}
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
          style={styles.input}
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
          style={styles.input}
          autoComplete="current-password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          editable={!busy}
        />
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Button
        active
        label={passwordMode || sentTo ? "Войти" : "Получить код"}
        onPress={submit}
        disabled={
          busy ||
          (sentTo
            ? !/^\d{6,10}$/.test(code.trim())
            : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || (passwordMode && !password))
        }
      />
      <Button
        label={passwordMode ? "Войти по коду из письма" : "Войти по паролю"}
        disabled={busy}
        onPress={() => {
          setPasswordMode(value => !value);
          setPassword("");
          setSentTo("");
          setCode("");
          setError("");
        }}
      />
      {sentTo && (
        <Button
          label="Запросить новый код"
          disabled={busy}
          onPress={() => {
            setSentTo("");
            setCode("");
            setError("");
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
  const [importError, setImportError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(localDiaryKey)
      .then((raw) => {
        if (active && raw) setLocalCopy(decode(raw));
      })
      .catch(() => {
        if (active)
          setImportError("Не удалось открыть дневник с этого устройства.");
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

  return (
    <DiaryScreen
      {...sync}
      session={session}
      ready={sync.ready && !signingOut}
      status={sync.pending ? 'Ожидает синхронизации' : sync.error ? 'Нет связи' : sync.ready ? 'Синхронизировано' : 'Подключение…'}
      account={
        <>
          <View style={styles.row}>
            <Text style={styles.muted}>
              {session.email}

            </Text>
            <Button label="Выйти" onPress={logout} disabled={signingOut} />
          </View>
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

export function CloudDiary() {
  const [session, setSession] = useState<CloudSession | null>(null);
  return session ? (
    <AccountDiary session={session} onLogout={() => setSession(null)} />
  ) : (
    <LocalWithLogin onLogin={setSession} />
  );
}
