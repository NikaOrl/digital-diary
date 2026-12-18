import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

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

type Proposal = { id: string; action: AssistantAction };

export function VoiceMessage({
  context,
  prepareAction,
}: {
  context: string;
  prepareAction: PrepareVoiceAction;
}) {
  const [mode, setMode] = useState<'voice' | 'text'>();
  const [draft, setDraft] = useState('');
  const [messageError, setMessageError] = useState('');
  const [reply, setReply] = useState('');
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [busy, setBusy] = useState(false);
  const [shareToday, setShareToday] = useState(false);
  const { connected, supported: localEnabled } = useLocalChatSession(
    Boolean(mode),
  );
  const cloud = useCloudAssistant(Boolean(mode));
  const cloudSession = cloud.session;
  const canSend = Boolean(cloud.connected || connected);
  const connectionLabel = cloud.connected
    ? 'OpenAI API подключён'
    : connected
      ? 'ChatGPT подключён'
      : cloudSession
        ? (cloud.error ?? 'Проверяю OpenAI API…')
        : localEnabled
          ? 'Проверяю локальное подключение…'
          : 'Войди в дневник, чтобы пользоваться помощником';

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessageError('');
    try {
      await action();
    } catch (failure) {
      setMessageError(
        cloudSession ? cloudAssistantError(failure) : localChatError(failure),
      );
    } finally {
      setBusy(false);
    }
  }

  function send(text: string) {
    const message = text.trim().slice(0, 4000);
    if (!message) return;
    setProposals([]);
    setReply('');
    void run(async () => {
      const sharedContext = shareToday ? context : undefined;
      let result: AssistantReply;
      if (cloudSession && (!cloud.error || !connected)) {
        result = await cloudSession.assistant<AssistantReply>('message', {
          message,
          context: sharedContext,
        });
      } else {
        const local = await sendLocalMessage(message, sharedContext);
        result = {
          text: local.text,
          actions: local.action
            ? [{ type: 'create_task', targets: [local.action.title] }]
            : [],
        };
      }
      setReply(result.text);
      setProposals(
        (result.actions ?? (result.action ? [result.action] : [])).flatMap(
          (item) => {
            const action = parseAssistantAction(item);
            return action ? [{ id: id(), action }] : [];
          },
        ),
      );
    });
  }

  const { cancel, error, phase, start, stop, supported } = useDictation(
    (text) => {
      setDraft(text);
      send(text);
    },
    cloudSession && !cloud.error
      ? async (audio, signal) => {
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
        }
      : undefined,
  );

  function open(next: 'voice' | 'text') {
    setDraft('');
    setReply('');
    setProposals([]);
    setMessageError('');
    setMode(next);
    if (next === 'voice') void start();
  }

  function close() {
    if (busy) return;
    cancel();
    setMode(undefined);
  }

  const prepared = proposals.map(({ id: requestId, action }) => ({
    id: requestId,
    change: prepareAction(action, requestId),
  }));
  const ready = prepared.some(({ change }) => typeof change !== 'string');

  function confirm() {
    void run(async () => {
      for (const { id: requestId, change } of prepared) {
        if (typeof change === 'string') continue;
        await change.apply();
        setProposals((current) =>
          current.filter((item) => item.id !== requestId),
        );
      }
      setReply('Подтверждённые изменения приняты.');
    });
  }

  return (
    <>
      <View style={[styles.row, local.launchers]}>
        {(['voice', 'text'] as const).map((next) => {
          const voice = next === 'voice';
          const label = voice ? 'Продиктовать' : 'Записать';
          return (
            <TouchPressable
              key={next}
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={voice && !supported}
              onPress={() => open(next)}
              style={({ pressed }) => [
                local.trigger,
                !voice && local.textTrigger,
                pressed &&
                  (voice ? local.triggerPressed : local.textTriggerPressed),
                voice && !supported && styles.disabled,
              ]}
            >
              <View
                aria-hidden
                style={[local.microphone, !voice && local.pencilBadge]}
              >
                {voice ? (
                  <>
                    <View style={local.micCapsule} />
                    <View style={local.micCradle} />
                    <View style={local.micStem} />
                    <View style={local.micBase} />
                  </>
                ) : (
                  <View style={local.pencil}>
                    <View style={local.pencilTip} />
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.buttonLabel,
                  local.triggerLabel,
                  !voice && local.textTriggerLabel,
                ]}
              >
                {label}
              </Text>
            </TouchPressable>
          );
        })}
      </View>
      {mode && (
        <EditorDialog onClose={close}>
          <DialogPanel
            title={mode === 'voice' ? 'Диктовка' : 'Записать команду'}
            journal
            onClose={close}
          >
            <Text accessibilityLiveRegion="polite" style={styles.smallLabel}>
              {connectionLabel}
            </Text>
            {mode === 'voice' && phase === 'recording' && (
              <Button label="Готово" active onPress={stop} />
            )}
            {mode === 'voice' &&
              phase === 'idle' &&
              !busy &&
              (error || messageError) && (
                <Button
                  label="Записать заново"
                  active
                  onPress={() => void start()}
                />
              )}
            {mode === 'text' && (
              <>
                <TextInput
                  accessibilityLabel="Текст команды"
                  autoFocus
                  multiline
                  maxLength={4000}
                  value={draft}
                  editable={!busy}
                  onChangeText={(text) => {
                    setDraft(text);
                    setProposals([]);
                  }}
                  placeholder="Например, добавь в продукты бананы"
                  style={[styles.input, local.draft]}
                />
                <View style={styles.row}>
                  <Button
                    label="Готово"
                    active
                    disabled={busy || !canSend || !draft.trim()}
                    onPress={() => send(draft)}
                  />
                  <Button
                    label="Учесть план на сегодня"
                    active={shareToday}
                    disabled={busy}
                    onPress={() => setShareToday(!shareToday)}
                  />
                </View>
              </>
            )}
            {(busy || status[phase]) && (
              <Text accessibilityLiveRegion="polite" style={styles.muted}>
                {busy ? 'Выполняю запрос…' : status[phase]}
              </Text>
            )}
            {!!(messageError || error) && (
              <Text accessibilityRole="alert" style={styles.error}>
                {messageError || error}
              </Text>
            )}
            {!!reply && (
              <Text
                selectable
                accessibilityLiveRegion="polite"
                style={styles.muted}
              >
                {reply}
              </Text>
            )}
            {prepared.length > 0 && (
              <View style={local.reply}>
                <Text style={styles.heading}>Изменения</Text>
                {prepared.map(({ id: requestId, change }) => (
                  <Text
                    key={requestId}
                    style={
                      typeof change === 'string' ? styles.error : styles.muted
                    }
                  >
                    {typeof change === 'string' ? change : change.description}
                  </Text>
                ))}
                <View style={styles.row}>
                  {ready && (
                    <Button
                      label="Подтвердить"
                      active
                      disabled={busy}
                      onPress={confirm}
                    />
                  )}
                  <Button
                    label="Отмена"
                    disabled={busy}
                    onPress={() => setProposals([])}
                  />
                </View>
              </View>
            )}
          </DialogPanel>
        </EditorDialog>
      )}
    </>
  );
}

const local = StyleSheet.create({
  launchers: { gap: 6 },
  trigger: {
    minHeight: 44,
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
  textTrigger: { backgroundColor: '#E6EDDF', borderColor: '#C8D7BF' },
  textTriggerPressed: { backgroundColor: '#D6E3CD' },
  textTriggerLabel: { color: '#304A35' },
  pencilBadge: { backgroundColor: '#F6F8F1', justifyContent: 'center' },
  pencil: {
    width: 4,
    height: 12,
    borderRadius: 1,
    backgroundColor: '#48644B',
    transform: [{ rotate: '39deg' }],
  },
  pencilTip: {
    position: 'absolute',
    bottom: -3,
    width: 0,
    height: 0,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderTopWidth: 3,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#48644B',
  },
  draft: { minHeight: 88, textAlignVertical: 'top' },
  reply: { padding: 10, backgroundColor: '#FFFFFF', borderRadius: 12, gap: 4 },
});
