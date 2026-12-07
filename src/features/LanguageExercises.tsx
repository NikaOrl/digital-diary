import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const wordPattern = /\p{L}+(?:[’'-]\p{L}+)*/gu;
const normalize = (text: string) =>
  text.trim().normalize('NFC').toLowerCase().replace(/’/g, "'");

type Exercise = {
  sentence: string;
  word: string;
  blank: string;
  tokens: string[];
  order: number[];
};

function exerciseFrom(text: string, attempt: number): Exercise | undefined {
  const sentences = (text.trim().match(/[^.!?\n]+[.!?]*/g) ?? [])
    .map((line) => line.trim())
    .filter((line) => (line.match(wordPattern) ?? []).length >= 3);
  const sentence = sentences[attempt % sentences.length];
  if (!sentence) return;
  const words = [...sentence.matchAll(wordPattern)];
  const chosen =
    words.find((word, index) => index > 0 && word[0].length >= 4) ?? words[1];
  const index = chosen.index ?? 0;
  const tokens = sentence.split(/\s+/);
  return {
    sentence,
    word: chosen[0],
    blank: `${sentence.slice(0, index)} _____ ${sentence.slice(index + chosen[0].length)}`,
    tokens,
    order: tokens.map((_, slot) => slot).reverse(),
  };
}

function ExerciseQuestions({
  exercise,
  onSaveWord,
  onSpeak,
}: {
  exercise: Exercise;
  onSaveWord: (word: string) => void;
  onSpeak?: (value: string) => void;
}) {
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [dictation, setDictation] = useState('');
  const [dictationChecked, setDictationChecked] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const assembled = selected.map((index) => exercise.tokens[index]).join(' ');
  return (
    <>
      <Card title="Вставь пропущенное слово">
        <Text selectable style={styles.muted}>
          {exercise.blank}
        </Text>
        <TextInput
          accessibilityLabel="Пропущенное слово"
          style={styles.input}
          autoCapitalize="none"
          value={answer}
          onChangeText={(value) => {
            setAnswer(value);
            setChecked(false);
          }}
        />
        <View style={styles.row}>
          <Button
            label="Проверить слово"
            onPress={() => setChecked(true)}
            disabled={!answer.trim()}
          />
          <Button label="В словарь" onPress={() => onSaveWord(exercise.word)} />
        </View>
        {checked && (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {normalize(answer) === normalize(exercise.word)
              ? 'Верно'
              : 'Попробуй ещё раз'}
          </Text>
        )}
      </Card>
      <Card title="Собери предложение">
        <Text style={styles.muted}>
          {assembled || 'Выбери слова по порядку'}
        </Text>
        <View style={styles.row}>
          {exercise.order
            .filter((index) => !selected.includes(index))
            .map((index) => (
              <Button
                key={index}
                label={exercise.tokens[index]}
                onPress={() => setSelected((current) => [...current, index])}
              />
            ))}
        </View>
        <Button
          label="Начать заново"
          onPress={() => setSelected([])}
          disabled={!selected.length}
        />
        {selected.length === exercise.tokens.length && (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {assembled === exercise.tokens.join(' ')
              ? 'Верно'
              : 'Проверь порядок слов'}
          </Text>
        )}
      </Card>
      {onSpeak && (
        <Card title="Диктант">
          <Button
            label="Прослушать предложение"
            onPress={() => onSpeak(exercise.sentence)}
          />
          <TextInput
            accessibilityLabel="Ответ на диктант"
            style={styles.input}
            autoCapitalize="none"
            value={dictation}
            onChangeText={(value) => {
              setDictation(value);
              setDictationChecked(false);
            }}
          />
          <Button
            label="Проверить диктант"
            disabled={!dictation.trim()}
            onPress={() => setDictationChecked(true)}
          />
          {dictationChecked && (
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {normalize(dictation) === normalize(exercise.sentence)
                ? 'Верно'
                : 'Проверь написание'}{' '}
              · {exercise.sentence}
            </Text>
          )}
        </Card>
      )}
    </>
  );
}

export function LanguageExercises({
  text,
  known,
  onChange,
  onSaveWord,
  onSpeak,
}: {
  text: string;
  known: string[];
  onChange: (value: string) => void;
  onSaveWord: (word: string) => void;
  onSpeak?: (value: string) => void;
}) {
  const [exercise, setExercise] = useState<Exercise>();
  const [attempt, setAttempt] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const knownWords = new Set(known.map(normalize));
  const candidates = exercise
    ? [
        ...new Map(
          (exercise.sentence.match(wordPattern) ?? [])
            .filter((word) => !knownWords.has(normalize(word)))
            .map((word) => [normalize(word), word]),
        ).values(),
      ].slice(0, 12)
    : [];
  return (
    <>
      <Card title="Задания из текста">
        <TextInput
          accessibilityLabel="Текст для упражнения"
          placeholder="Вставь текст на изучаемом языке"
          multiline
          maxLength={8000}
          style={[styles.input, styles.multiline]}
          value={text}
          onChangeText={onChange}
        />
        <View style={styles.row}>
          <Button
            label="Сделать задания"
            active
            disabled={!text.trim()}
            onPress={() => {
              const next = exerciseFrom(text, attempt);
              setExercise(next);
              setInvalid(!next);
              setAttempt((value) => value + 1);
            }}
          />
          {onSpeak && (
            <Button
              label="Прослушать текст"
              disabled={!text.trim()}
              onPress={() => onSpeak(text)}
            />
          )}
        </View>
        {invalid && (
          <Text style={styles.error}>
            Нужно предложение хотя бы из трёх слов.
          </Text>
        )}
        {candidates.length > 0 && (
          <>
            <Text style={styles.muted}>
              Слова из задания, которых ещё нет в словаре
            </Text>
            <View style={styles.row}>
              {candidates.map((word) => (
                <Button
                  key={word}
                  label={word}
                  style={styles.wordChip}
                  onPress={() => onSaveWord(word)}
                />
              ))}
            </View>
          </>
        )}
      </Card>
      {exercise && (
        <ExerciseQuestions
          key={attempt}
          exercise={exercise}
          onSaveWord={onSaveWord}
          onSpeak={onSpeak}
        />
      )}
    </>
  );
}
