import { useState } from 'react';
import { Linking, StyleSheet, Text, TextInput, View } from 'react-native';

import { id } from '../../../diary';
import {
  type AssistantAction,
  type AssistantReply,
  parseAssistantAction,
} from '../../../supabase/functions/_shared/diaryAssistantAction';
import type { PrepareVoiceAction } from '../../planning/voiceActions';
import { Button } from '../../ui/components';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';
import { localChatError, sendLocalMessage } from './localChatGPT.web';
import { cloudAssistantError, useCloudAssistant } from './useCloudAssistant';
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
  prepareAction,
}: {
  context: string;
  compact: boolean;
  prepareAction: PrepareVoiceAction;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState('');
  const [localError, setLocalError] = useState('');
  const [reply, setReply] = useState('');
  const [proposal, setProposal] = useState<{
    id: string;
    action: AssistantAction;
  }>();
  const [busy, setBusy] = useState(false);
  const [shareToday, setShareToday] = useState(false);
  const {
    connected,
    supported: localEnabled,
    session,
    error: sessionError,
  } = useLocalChatSession(expanded);
  const cloud = useCloudAssistant(expanded);
  const cloudSession = cloud.connected ? cloud.session : undefined;
  const canSend = Boolean(cloudSession || connected);
  const connectionLabel = cloudSession
    ? 'OpenAI API подключён'
    : connected
      ? 'ChatGPT подключён'
      : cloud.session
        ? (cloud.error ?? 'Проверяю OpenAI API…')
        : localEnabled && !session && !sessionError
          ? 'Проверяю ChatGPT…'
          : 'Войди в дневник, чтобы отправить сообщение';

  const { cancel, error, phase, start, stop, supported } = useDictation(
    (text) =>
      setDraft((previous) =>
        [previous.trim(), text].filter(Boolean).join(' ').slice(0, 4000),
      ),
    cloudSession &&
      (async (audio, signal) => {
        const form = new FormData();
        form.set('audio', audio);
        try {
          return (
            await cloudSession.assistant<{ text: string }>(
              'transcribe',
              form,
              signal,
            )
          ).text;
        } catch (failure) {
          throw new Error(cloudAssistantError(failure), { cause: failure });
        }
      }),
  );

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setLocalError('');
    try {
      await action();
    } catch (failure) {
      setLocalError(
        cloudSession ? cloudAssistantError(failure) : localChatError(failure),
      );
    } finally {
      setBusy(false);
    }
  }

  function send() {
    setProposal(undefined);
    void run(async () => {
      const sharedContext = shareToday ? context : undefined;
      const message = draft.trim();
      let result: AssistantReply;
      if (cloudSession) {
        result = await cloudSession.assistant<AssistantReply>('message', {
          message,
          context: sharedContext,
        });
      } else {
        const local = await sendLocalMessage(message, sharedContext);
        result = {
          text: local.text,
          action: local.action && {
            type: 'create_task',
            targets: [local.action.title],
          },
        };
      }
      setReply(result.text);
      const action = parseAssistantAction(result.action);
      if (action) setProposal({ id: id(), action });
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
    <TouchPressable
      accessibilityRole="button"
      accessibilityLabel={compact ? 'Диктовка' : 'Продиктовать'}
      onPress={() => setExpanded(true)}
      style={({ pressed }) => [local.trigger, pressed && local.triggerPressed]}
    >
      <View aria-hidden style={local.microphone}>
        <View style={local.micCapsule} />
        <View style={local.micCradle} />
        <View style={local.micStem} />
        <View style={local.micBase} />
      </View>
      <Text style={[styles.buttonLabel, local.triggerLabel]}>
        {compact ? 'Диктовка' : 'Продиктовать'}
      </Text>
    </TouchPressable>
  );

  function close() {
    if (busy) return;
    if (phase !== 'idle') cancel();
    setExpanded(false);
  }

  const connectionStatus = (
    <Text
      accessibilityLiveRegion="polite"
      style={[local.connection, canSend && local.connected]}
    >
      {connectionLabel}
    </Text>
  );
  const prepared = proposal && prepareAction(proposal.action, proposal.id);
  const composer = (
    <>
      <TextInput
        accessibilityLabel="Черновик сообщения"
        multiline
        maxLength={4000}
        value={draft}
        onChangeText={(text) => {
          setDraft(text);
          setProposal(undefined);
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
            disabled={busy || (phase !== 'idle' && phase !== 'recording')}
            onPress={
              phase === 'recording'
                ? stop
                : () => {
                    setProposal(undefined);
                    void start();
                  }
            }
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
      {canSend && (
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
      {typeof prepared === 'string' && (
        <Text accessibilityRole="alert" style={styles.error}>
          {prepared}
        </Text>
      )}
      {prepared && typeof prepared !== 'string' && (
        <View style={local.reply}>
          <Text style={styles.heading}>Подтвердить изменение</Text>
          <Text style={styles.muted}>{prepared.description}</Text>
          <View style={styles.row}>
            <Button
              label="Подтвердить"
              active
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await prepared.apply();
                  setProposal(undefined);
                  setReply('Изменение принято.');
                })
              }
            />
            <Button
              label="Отмена"
              disabled={busy}
              onPress={() => setProposal(undefined)}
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
    </>
  );

  if (compact) {
    return (
      <>
        {trigger}
        {expanded && (
          <EditorDialog onClose={close}>
            <DialogPanel title="Сообщение помощнику" journal onClose={close}>
              <View style={styles.row}>{connectionStatus}</View>
              {composer}
            </DialogPanel>
          </EditorDialog>
        )}
      </>
    );
  }
  return expanded ? (
    <View style={[local.panel, styles.group]}>
      <View style={styles.row}>
        <View style={local.titleGroup}>
          <Text style={[styles.journalHeading, local.heading]}>
            Сообщение помощнику
          </Text>
          {connectionStatus}
        </View>
        <Button label="Свернуть" disabled={busy} onPress={close} />
      </View>
      {composer}
    </View>
  ) : (
    <View style={[local.panel, local.summary]}>
      <Text style={[styles.heading, local.title]}>Сообщение помощнику</Text>
      {trigger}
    </View>
  );
}

const local = StyleSheet.create({
  trigger: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    paddingLeft: 6,
    paddingRight: 13,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#DED0E3',
    backgroundColor: '#F6EDF7',
  },
  triggerPressed: { backgroundColor: '#EADBF0' },
  triggerLabel: { color: '#563761' },
  microphone: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E8D8ED',
    alignItems: 'center',
    position: 'relative',
  },
  micCapsule: {
    position: 'absolute',
    top: 5,
    width: 7,
    height: 11,
    borderRadius: 4,
    backgroundColor: '#684374',
  },
  micCradle: {
    position: 'absolute',
    top: 10,
    width: 13,
    height: 10,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: '#684374',
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
  },
  micStem: {
    position: 'absolute',
    top: 19,
    width: 1.5,
    height: 4,
    backgroundColor: '#684374',
  },
  micBase: {
    position: 'absolute',
    top: 22,
    width: 7,
    height: 1.5,
    backgroundColor: '#684374',
  },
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
