import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { id } from '../../../diary';
import {
  type AssistantAction,
  type AssistantReply,
  parseAssistantAction,
} from '../../../supabase/functions/_shared/diaryAssistantAction';
import { parseLocalTaskDraft } from '../../../supabase/functions/_shared/diaryAssistantLocalTask';
import { TaskCreationError } from '../../planning/taskCreation';
import type { PrepareVoiceAction } from '../../planning/voiceActions';
import { Button } from '../../ui/components';
import { useDialogRequest } from '../../ui/dialogPending';
import { EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';
import { type AssistantTurn, replyToAssistant } from './assistantConversation';
import { localChatError, sendLocalMessage } from './localChatGPT.web';
import { refineLocalTaskDraft } from './localTaskRefinement';
import { keepPlanIntent } from './planCommandIntent';
import { taskDraftDecision } from './taskDraftDecision';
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
  iconOnly,
  today,
  defaultListName,
}: {
  context: string;
  prepareAction: PrepareVoiceAction;
  iconOnly: boolean;
  today: string;
  defaultListName?: string;
}) {
  const [mode, setMode] = useState<'voice' | 'text'>();
  const [draft, setDraft] = useState('');
  const [messageError, setMessageError] = useState('');
  const [reply, setReply] = useState('');
  const [turn, setTurn] = useState<AssistantTurn>();
  const [replying, setReplying] = useState(false);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [unresolvedEdit, setUnresolvedEdit] = useState(false);
  const { pending: busy, begin, finish } = useDialogRequest();
  const { connected, supported: localEnabled } = useLocalChatSession(
    Boolean(mode),
  );
  const cloud = useCloudAssistant(Boolean(mode));
  const cloudSession = cloud.session;
  const connectionLabel = cloud.connected
    ? 'OpenAI API подключён'
    : connected
      ? 'ChatGPT подключён'
      : cloudSession
        ? (cloud.error ?? 'Проверяю OpenAI API…')
        : localEnabled
          ? 'Дела можно добавлять локально. Проверяю подключение ChatGPT…'
          : 'Дела можно добавлять локально, без входа';

  async function run(action: () => Promise<void>) {
    if (!begin()) return;
    setMessageError('');
    try {
      await action();
    } catch (failure) {
      setMessageError(
        failure instanceof TaskCreationError
          ? failure.message
          : cloudSession
            ? cloudAssistantError(failure)
            : localChatError(failure),
      );
    } finally {
      finish();
    }
  }

  function send(text: string) {
    const user = text.trim().slice(0, 4000);
    if (!user || busy) return;
    const taskOnly =
      proposals.length === 1 &&
      proposals[0].action.type === 'create_task_draft';
    const decision = taskDraftDecision(user, taskOnly, ready);
    if (decision === 'save') return confirm();
    if (decision === 'cancel') return discard();
    const message = replyToAssistant(
      user,
      turn,
      proposals.map(({ action }) => action),
    );
    void run(async () => {
      let result: AssistantReply;
      const previous = proposals[0]?.action;
      const refined =
        replying && taskOnly && previous?.type === 'create_task_draft'
          ? refineLocalTaskDraft(user, previous.taskDraft, today)
          : undefined;
      const localDraft =
        refined ?? (!cloud.connected && parseLocalTaskDraft(user, today));
      if (localDraft) {
        result = localDraft;
      } else if (cloudSession && (!cloud.error || !connected)) {
        result = await cloudSession.assistant<AssistantReply>('message', {
          message,
          context,
          today,
        });
      } else if (connected) {
        const local = await sendLocalMessage(message, context);
        result = {
          text: local.text,
          actions: local.action
            ? [{ type: 'create_task', targets: [local.action.title] }]
            : [],
        };
      } else {
        setMessageError(
          taskOnly
            ? 'Назови поле и новое значение, например «дедлайн до марта».'
            : 'Локально начни с «Добавь дело…». Для других команд подключи помощника.',
        );
        if (taskOnly) setUnresolvedEdit(true);
        return;
      }
      setTurn({
        user: turn ? [turn.user, user].join(' · ').slice(-4000) : user,
        assistant: result.text,
      });
      setReply(result.text);
      setReplying(false);
      setDraft('');
      const actions = (
        result.actions ?? (result.action ? [result.action] : [])
      ).flatMap((item) => {
        const action = parseAssistantAction(item, today);
        if (!action) return [];
        if (
          action.type === 'create_task_draft' &&
          defaultListName &&
          !action.taskDraft.listName
        )
          return [
            {
              ...action,
              taskDraft: { ...action.taskDraft, listName: defaultListName },
            },
          ];
        return [action];
      });
      const proposed = keepPlanIntent(user, actions);
      if (proposed !== actions)
        setReply('Проверь изменение в плане на сегодня.');
      if (proposed.length || !replying || !taskOnly) {
        setProposals(proposed.map((action) => ({ id: id(), action })));
        setUnresolvedEdit(false);
      } else {
        setUnresolvedEdit(true);
      }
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
    setUnresolvedEdit(false);
    setDraft('');
    setReply('');
    setTurn(undefined);
    setReplying(false);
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

  function discard() {
    cancel();
    setUnresolvedEdit(false);
    setProposals([]);
    setTurn(undefined);
    setReply('Черновик отменён.');
    setDraft('');
    setReplying(false);
    setMessageError('');
  }

  const prepared = proposals.map(({ id: requestId, action }) => ({
    id: requestId,
    change: prepareAction(action, requestId),
  }));
  const ready =
    !unresolvedEdit &&
    prepared.some(({ change }) => typeof change !== 'string');

  function openReply() {
    setDraft('');
    setMessageError('');
    setReplying(true);
    if (mode === 'voice') void start();
  }

  function switchMode(next: 'voice' | 'text') {
    if (mode === next || busy || phase !== 'idle') return;
    cancel();
    setMessageError('');
    setMode(next);
    if (next === 'voice') setReplying(false);
  }

  const offerReply = Boolean(turn && !replying && phase === 'idle' && !busy);
  function confirm() {
    void run(async () => {
      for (const { id: requestId, change } of prepared) {
        if (typeof change === 'string') continue;
        await change.apply();
        setProposals((current) =>
          current.filter((item) => item.id !== requestId),
        );
      }
      setTurn(undefined);
      setReplying(false);
      cancel();
      setMode(undefined);
    });
  }

  return (
    <>
      <View style={[styles.row, iconOnly && local.iconStack]}>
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
                iconOnly && local.iconButton,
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
                  <Svg width={24} height={24} viewBox="0 0 24 24">
                    <Path
                      d="M6.5 15.9 13.9 4.2a2.1 2.1 0 0 1 2.9-.6l1.2.8a2.1 2.1 0 0 1 .6 2.9L11.2 19l-5.3 2.2.6-5.3Zm5.8-9.2L17 9.8M6.5 15.9l4.7 3.1"
                      fill="none"
                      stroke="#48644B"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
              </View>
              {!iconOnly && (
                <Text
                  style={[
                    styles.buttonLabel,
                    local.triggerLabel,
                    !voice && local.textTriggerLabel,
                  ]}
                >
                  {label}
                </Text>
              )}
            </TouchPressable>
          );
        })}
      </View>
      {mode && (
        <EditorDialog
          pending={busy || phase === 'loading' || phase === 'transcribing'}
          title={mode === 'voice' ? 'Диктовка' : 'Записать команду'}
          journal
          onClose={close}
        >
          <Text accessibilityLiveRegion="polite" style={styles.smallLabel}>
            {connectionLabel}
          </Text>
          <View style={local.modeSwitch} accessibilityLabel="Режим ввода">
            {(['voice', 'text'] as const).map((next) => {
              const label = next === 'voice' ? 'Голосом' : 'Текстом';
              return (
                <TouchPressable
                  key={next}
                  accessibilityRole="button"
                  accessibilityState={{ selected: next === mode }}
                  disabled={
                    busy || phase !== 'idle' || (next === 'voice' && !supported)
                  }
                  onPress={() => switchMode(next)}
                  style={[
                    local.modeOption,
                    next === mode && local.modeSelected,
                  ]}
                >
                  <Text style={styles.buttonLabel}>{label}</Text>
                </TouchPressable>
              );
            })}
          </View>
          {phase === 'recording' && (
            <Button label="Готово" active onPress={stop} />
          )}
          {mode === 'voice' &&
            phase === 'idle' &&
            !busy &&
            (!turn || (replying && (error || messageError))) && (
              <Button
                label={
                  error || messageError ? 'Записать заново' : 'Начать запись'
                }
                active
                onPress={() => void start()}
              />
            )}
          {mode === 'text' && (!turn || replying) && phase === 'idle' && (
            <>
              <TextInput
                accessibilityLabel={
                  replying ? 'Текст уточнения' : 'Текст команды'
                }
                autoFocus
                multiline
                maxLength={4000}
                value={draft}
                editable={!busy}
                onChangeText={(text) => {
                  setDraft(text);
                }}
                placeholder={
                  replying
                    ? 'Напиши уточнение'
                    : 'Например, добавь в продукты бананы'
                }
                style={[styles.input, local.draft]}
              />
              <View style={styles.row}>
                <Button
                  label="Готово"
                  active
                  disabled={busy || !draft.trim()}
                  onPress={() => send(draft)}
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
          {offerReply && !prepared.length && (
            <Button label="Ответить" onPress={openReply} />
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
                    disabled={busy || replying || phase !== 'idle'}
                    onPress={confirm}
                  />
                )}
                {offerReply && <Button label="Ответить" onPress={openReply} />}
                <Button label="Отмена" disabled={busy} onPress={discard} />
              </View>
            </View>
          )}
        </EditorDialog>
      )}
    </>
  );
}

const local = StyleSheet.create({
  modeSwitch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    gap: 2,
    padding: 2,
    borderRadius: 13,
    backgroundColor: '#EFF2EA',
  },
  modeOption: {
    minHeight: 44,
    paddingHorizontal: 13,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 11,
  },
  modeSelected: { backgroundColor: '#DDE8D6' },
  iconStack: { flexDirection: 'column', flexWrap: 'nowrap', gap: 4 },
  iconButton: {
    width: 68,
    justifyContent: 'center',
    paddingLeft: 0,
    paddingRight: 0,
  },
  trigger: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'center',
    paddingHorizontal: 10,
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
  textTrigger: { backgroundColor: '#F6F8F1', borderColor: '#C8D7BF' },
  textTriggerPressed: { backgroundColor: '#E6EDDF' },
  textTriggerLabel: { color: '#304A35' },
  pencilBadge: { justifyContent: 'center' },
  draft: { minHeight: 88, textAlignVertical: 'top' },
  reply: { padding: 10, backgroundColor: '#FFFFFF', borderRadius: 12, gap: 4 },
});
