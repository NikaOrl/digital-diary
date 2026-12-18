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
import { useCloudAssistant } from './useCloudAssistant';
import { useLocalChatSession } from './useLocalChatSession.web';

export function ChatGPTSettings() {
  const { supported, session, setSession, error, connected, reload } =
    useLocalChatSession(true);
  const cloud = useCloudAssistant(true);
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

  const cloudCard = (
    <Card title="Голосовой помощник">
      <Text style={styles.muted} accessibilityLiveRegion="polite">
        {cloud.connected
          ? 'OpenAI API подключён. Диктовка и ответы доступны на телефоне.'
          : cloud.session
            ? (cloud.error ?? 'Проверяю OpenAI API…')
            : 'Войди в дневник, чтобы проверить подключение.'}
      </Text>
      {!!cloud.error && (
        <Button label="Проверить подключение" onPress={cloud.retry} />
      )}
    </Card>
  );
  if (!supported) return cloudCard;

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
    <>
      {cloudCard}
      <Card title="ChatGPT Plus">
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
    </>
  );
}
