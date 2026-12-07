import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card } from '../../ui/components';
import { styles } from '../../ui/styles';
import {
  cancelLocalConnection,
  connectLocal,
  disconnectLocal,
  localChatError,
  type LocalSession,
} from './localChatGPT.web';
import { useLocalChatSession } from './useLocalChatSession.web';

export function ChatGPTSettings() {
  const { supported, session, setSession, error, connected, reload } =
    useLocalChatSession(true);
  const [operation, setOperation] = useState<'connect' | 'disconnect'>();
  const [actionError, setActionError] = useState('');

  async function change(
    action: 'connect' | 'disconnect',
    request: () => Promise<LocalSession>,
  ) {
    setOperation(action);
    setActionError('');
    try {
      const next = await request();
      setSession(next);
      if (action === 'connect' && !next.sharing) {
        setActionError(
          'При входе разреши использовать свой план ChatGPT для ответов.',
        );
      }
    } catch (failure) {
      setActionError(localChatError(failure));
    } finally {
      setOperation(undefined);
    }
  }

  if (!supported) {
    return (
      <Card title="ChatGPT Plus" journal>
        <Text style={styles.muted}>
          Подключение Plus доступно в локальной веб-версии на Mac. Здесь можно
          скопировать черновик диктовки и открыть ChatGPT.
        </Text>
      </Card>
    );
  }

  const message = actionError || error;
  const status =
    operation === 'connect'
      ? 'Жду подтверждения в окне OpenAI…'
      : connected
        ? 'Подключён'
        : session || error
          ? 'Не подключён'
          : 'Проверяю подключение…';

  return (
    <Card title="ChatGPT Plus" journal>
      <Text style={styles.muted} accessibilityLiveRegion="polite">
        {status}
      </Text>
      <View style={styles.row}>
        {operation === 'connect' ? (
          <Button
            label="Отменить подключение"
            onPress={() => {
              void cancelLocalConnection().catch((failure: unknown) =>
                setActionError(localChatError(failure)),
              );
            }}
          />
        ) : connected ? (
          <Button
            label="Отключить ChatGPT"
            disabled={operation === 'disconnect'}
            onPress={() => void change('disconnect', disconnectLocal)}
          />
        ) : session ? (
          <Button
            label="Подключить ChatGPT Plus"
            active
            onPress={() => void change('connect', connectLocal)}
          />
        ) : error ? (
          <Button
            label="Проверить подключение"
            onPress={() => {
              setActionError('');
              reload();
            }}
          />
        ) : null}
      </View>
      {!!message && (
        <Text accessibilityRole="alert" style={styles.error}>
          {message}
        </Text>
      )}
    </Card>
  );
}
