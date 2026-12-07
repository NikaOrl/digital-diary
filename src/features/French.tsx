import { useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';

import {
  type Diary,
  id,
  type Language,
  saveItem,
  type Word,
  wordOfDay,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { SectionColumns } from '../ui/SectionColumns';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { FocusCard } from './FocusCard';
import { FrenchExercises } from './FrenchExercises';

const emptyWord: Word = { id: '', french: '', translation: '', emoji: '' };

export function French({
  data,
  setData,
  today,
  now,
  language,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  now: number;
  language: Language;
}) {
  const [draft, setDraft] = useState(emptyWord);
  const [review, setReview] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const wordInput = useRef<TextInput>(null);
  const words = data.languages?.[language]?.words ?? [];
  const locale = language === 'Нидерландский' ? 'nl-NL' : 'en-GB';
  const update = (
    change: (entry: { words: Word[]; text: string }) => {
      words: Word[];
      text: string;
    },
  ) =>
    setData((current) => ({
      ...current,
      languages: {
        ...current.languages,
        [language]: change(
          current.languages?.[language] ?? { words: [], text: '' },
        ),
      },
    }));
  const daily = wordOfDay(words, today);
  const card = words[review % words.length];
  const canSpeak =
    Platform.OS === 'web' && typeof speechSynthesis !== 'undefined';

  function speak(value: string) {
    setVoiceError('');
    const phrase = new SpeechSynthesisUtterance(value);
    phrase.lang = locale;
    phrase.onerror = (event) => {
      if (event.error !== 'canceled' && event.error !== 'interrupted')
        setVoiceError('Озвучка недоступна в этом браузере.');
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(phrase);
  }

  function saveWord() {
    const word = {
      id: draft.id || id(),
      french: draft.french.trim(),
      translation: draft.translation.trim(),
      emoji: draft.emoji.trim(),
    };
    update((entry) => ({ ...entry, words: saveItem(entry.words, word) }));
    setDraft(emptyWord);
  }

  return (
    <>
      <SectionHeader
        title={language}
        subtitle={`${words.length} в словаре · занятие на 20 минут`}
      />
      <SectionColumns
        primary={
          <>
            <FrenchExercises
              text={data.languages?.[language]?.text ?? ''}
              known={words.map((word) => word.french)}
              onChange={(text) => update((entry) => ({ ...entry, text }))}
              onSpeak={canSpeak ? speak : undefined}
              onSaveWord={(french) => {
                setDraft(
                  words.find(
                    (word) =>
                      word.french.toLocaleLowerCase(locale) ===
                      french.toLocaleLowerCase(locale),
                  ) ?? { ...emptyWord, french },
                );
                wordInput.current?.focus();
              }}
            />
            <Card title="Словарь">
              <TextInput
                ref={wordInput}
                accessibilityLabel="Слово на изучаемом языке"
                placeholder="Новое слово"
                style={styles.input}
                value={draft.french}
                onChangeText={(french) =>
                  setDraft((current) => ({ ...current, french }))
                }
              />
              <TextInput
                accessibilityLabel="Перевод"
                placeholder="Перевод"
                style={styles.input}
                value={draft.translation}
                onChangeText={(translation) =>
                  setDraft((current) => ({ ...current, translation }))
                }
              />
              <TextInput
                accessibilityLabel="Эмодзи-иллюстрация"
                placeholder="Эмодзи для слова"
                style={styles.input}
                maxLength={16}
                value={draft.emoji}
                onChangeText={(emoji) =>
                  setDraft((current) => ({ ...current, emoji }))
                }
              />
              <View style={styles.row}>
                <Button
                  label={draft.id ? 'Сохранить слово' : 'Добавить слово'}
                  active
                  onPress={saveWord}
                  disabled={!draft.french.trim() || !draft.translation.trim()}
                />
                {!!draft.id && (
                  <Button
                    label="Отменить правку"
                    onPress={() => setDraft(emptyWord)}
                  />
                )}
              </View>
              {words.map((word) => (
                <View key={word.id} style={styles.task}>
                  <Text style={styles.heading}>
                    {word.emoji} {word.french}
                  </Text>
                  <Text style={styles.muted}>{word.translation}</Text>
                  <View style={styles.row}>
                    {canSpeak && (
                      <Button
                        label="Озвучить"
                        onPress={() => speak(word.french)}
                      />
                    )}
                    <Button label="Править" onPress={() => setDraft(word)} />
                    <Button
                      label="Удалить"
                      onPress={() => {
                        update((entry) => ({
                          ...entry,
                          words: entry.words.filter(
                            (item) => item.id !== word.id,
                          ),
                        }));
                        if (draft.id === word.id) setDraft(emptyWord);
                        setRevealed(false);
                      }}
                    />
                  </View>
                </View>
              ))}
            </Card>
            {card && (
              <Card title="Карточки для повторения">
                <Text style={styles.heading}>
                  {card.emoji} {card.french}
                </Text>
                {revealed && (
                  <Text style={styles.muted}>{card.translation}</Text>
                )}
                <View style={styles.row}>
                  <Button
                    label={revealed ? 'Скрыть перевод' : 'Показать перевод'}
                    onPress={() => setRevealed((value) => !value)}
                  />
                  <Button
                    label="Следующая карточка"
                    disabled={words.length < 2}
                    onPress={() => {
                      setReview((value) => value + 1);
                      setRevealed(false);
                    }}
                  />
                </View>
              </Card>
            )}
          </>
        }
        secondary={
          <>
            {daily && (
              <Card title="Слово дня">
                <Text style={styles.heading}>
                  {daily.emoji} {daily.french}
                </Text>
                <Text style={styles.muted}>{daily.translation}</Text>
                {canSpeak && (
                  <Button
                    label="Озвучить слово"
                    onPress={() => speak(daily.french)}
                  />
                )}
              </Card>
            )}
            {!!voiceError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {voiceError}
              </Text>
            )}
            <FocusCard
              data={data}
              setData={setData}
              now={now}
              today={today}
              minutes={20}
              preferred={language}
            />
          </>
        }
      />
    </>
  );
}
