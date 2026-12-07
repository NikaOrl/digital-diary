import { useState } from 'react';
import {
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { id } from '../../../diary';
import { Button } from '../../ui/components';
import { styles } from '../../ui/styles';
import { localChatError, sendLocalMessage } from './localChatGPT.web';
import { useDictation } from './useDictation.web';
import { useLocalChatSession } from './useLocalChatSession.web';

const status = {
  idle: '',
  permission: 'Жду разрешения на микрофон…',
  recording: 'Записываю…',
  loading: 'Подготавливаю Whisper…',
  transcribing: 'Распознаю речь…',
};

export function VoiceMessage({
  context,
  compact,
  addTask,
}: {
  context: string;
  compact: boolean;
  addTask: (title: string, requestId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState('');
  const [localError, setLocalError] = useState('');
  const [reply, setReply] = useState('');
  const [proposal, setProposal] = useState<{ id: string; title: string }>();
  const [busy, setBusy] = useState(false);
  const [shareToday, setShareToday] = useState(false);
  const {
    connected,
    supported: localEnabled,
    session,
    error: sessionError,
  } = useLocalChatSession(expanded);
  const connectionLabel = connected
    ? 'ChatGPT подключён'
    : localEnabled && !session && !sessionError
      ? 'Проверяю ChatGPT…'
      : 'ChatGPT не подключён';

  const { cancel, error, phase, start, stop, supported } = useDictation(
    (text) =>
      setDraft((previous) => [previous.trim(), text].filter(Boolean).join(' ')),
  );

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setLocalError('');
    try {
      await action();
    } catch (failure) {
      setLocalError(localChatError(failure));
    } finally {
      setBusy(false);
    }
  }

  function send() {
    setProposal(undefined);
    void run(async () => {
      const result = await sendLocalMessage(
        draft.trim(),
        shareToday ? context : undefined,
      );
      setReply(result.text);
      if (result.action?.type === 'create_task') {
        setProposal({ id: id(), title: result.action.title });
      }
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.trim());
      setFeedback('Текст скопирован. Вставь его в ChatGPT.');
    } catch {
      setFeedback('Выдели и скопируй текст из поля.');
    }
  }

  const trigger = (
    <Button
      label={compact ? 'Диктовка' : 'Продиктовать'}
      active
      style={compact ? local.trigger : undefined}
      onPress={() => setExpanded(true)}
    />
  );

  function close() {
    if (busy) return;
    if (phase !== 'idle') cancel();
    setExpanded(false);
  }

  const composer = (
    <View style={[local.panel, compact && local.dialog, styles.group]}>
      <View style={styles.row}>
        <View style={local.titleGroup}>
          <Text style={[styles.heading, local.heading]}>
            Сообщение помощнику
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={[local.connection, connected && local.connected]}
          >
            {connectionLabel}
          </Text>
        </View>
        <Button
          label={compact ? 'Закрыть' : 'Свернуть'}
          disabled={busy}
          onPress={close}
        />
      </View>
      <TextInput
        accessibilityLabel="Черновик сообщения"
        multiline
        maxLength={4000}
        value={draft}
        onChangeText={(text) => {
          setDraft(text);
          setFeedback('');
        }}
        placeholder="Скажи или напиши, что хочешь спросить"
        style={[styles.input, local.draft]}
      />
      <View style={styles.row}>
        {supported && (
          <Button
            label={phase === 'recording' ? 'Остановить запись' : 'Записать'}
            active
            disabled={phase !== 'idle' && phase !== 'recording'}
            onPress={phase === 'recording' ? stop : () => void start()}
          />
        )}
        {phase !== 'idle' && (
          <Button label="Отменить запись" onPress={cancel} />
        )}
        <Button
          label="Скопировать"
          disabled={!draft.trim()}
          onPress={() => void copy()}
        />
        <Button
          label="Открыть ChatGPT"
          onPress={() => {
            void Linking.openURL('https://chatgpt.com/').catch(() =>
              setFeedback('Открой chatgpt.com и вставь черновик.'),
            );
          }}
        />
      </View>
      {connected && (
        <View style={styles.row}>
          <Button
            label={busy ? 'Жду ответ…' : 'Отправить'}
            active
            disabled={
              busy || !draft.trim() || draft.length > 4000 || phase !== 'idle'
            }
            onPress={send}
          />
          <Button
            label={
              shareToday
                ? 'План на сегодня включён'
                : 'Добавить план на сегодня'
            }
            active={shareToday}
            disabled={busy}
            onPress={() => setShareToday(!shareToday)}
          />
        </View>
      )}
      {!!localError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {localError}
        </Text>
      )}
      {!!reply && (
        <View style={local.reply}>
          <Text style={styles.heading}>Ответ помощника</Text>
          <Text
            selectable
            accessibilityLiveRegion="polite"
            style={styles.muted}
          >
            {reply}
          </Text>
        </View>
      )}
      {proposal && (
        <View style={local.reply}>
          <Text style={styles.heading}>{proposal.title}</Text>
          <Text style={styles.muted}>Список дел · без даты</Text>
          <View style={styles.row}>
            <Button
              label="Добавить задачу"
              active
              onPress={() => {
                addTask(proposal.title, proposal.id);
                setProposal(undefined);
                setReply(`Добавлено в список дел: ${proposal.title}`);
              }}
            />
            <Button
              label="Отмена"
              onPress={() => {
                setProposal(undefined);
                setReply('Добавление отменено.');
              }}
            />
          </View>
        </View>
      )}
      {!supported && (
        <Text style={styles.muted}>
          Для записи открой дневник через HTTPS или localhost в браузере с
          доступом к микрофону.
        </Text>
      )}
      {!!status[phase] && (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {status[phase]}
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {!!feedback && (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {feedback}
        </Text>
      )}
    </View>
  );

  if (compact) {
    return (
      <>
        {trigger}
        {expanded && (
          <Modal transparent animationType="fade" onRequestClose={close}>
            <View style={local.backdrop}>{composer}</View>
          </Modal>
        )}
      </>
    );
  }
  return expanded ? (
    composer
  ) : (
    <View style={[local.panel, local.summary]}>
      <Text style={[styles.heading, local.title]}>Сообщение помощнику</Text>
      {trigger}
    </View>
  );
}

const local = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#25352555',
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: { width: '100%', maxWidth: 520, marginTop: 0, padding: 16 },
  trigger: { minHeight: 36, paddingHorizontal: 14 },
  panel: {
    backgroundColor: '#EDF2E6',
    borderColor: '#DBE5D4',
    borderWidth: 1,
    borderRadius: 16,
    marginTop: 8,
    padding: 8,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 15 },
  heading: { fontSize: 15 },
  titleGroup: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  connection: {
    fontSize: 11,
    fontWeight: '700',
    color: '#53634E',
    backgroundColor: '#E0E7D9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  connected: { color: '#25451D', backgroundColor: '#CFE6BE' },
  draft: { minHeight: 88, textAlignVertical: 'top' },
  reply: { padding: 10, backgroundColor: '#FFFFFF', borderRadius: 12, gap: 4 },
});
