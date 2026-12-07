import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import type { Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const questions = [
  [2, 3],
  [4, 2],
  [1, 5],
] as const;

export function MorningStart({
  today,
  data,
  setData,
}: {
  today: string;
  data: Diary;
  setData: UpdateDiary;
}) {
  const [step, setStep] = useState<number>();
  const [answer, setAnswer] = useState('');
  const [incorrect, setIncorrect] = useState(false);
  if (data.morningDays?.includes(today)) return null;
  if (step === undefined)
    return <Button label="Мягкий старт" onPress={() => setStep(0)} />;
  const [left, right] = questions[step];

  return (
    <Card title={`Утренний пример ${step + 1} из ${questions.length}`}>
      <Text style={styles.heading}>
        {left} + {right} = ?
      </Text>
      <TextInput
        accessibilityLabel="Ответ на утренний пример"
        style={styles.input}
        keyboardType="number-pad"
        value={answer}
        onChangeText={(value) => {
          setAnswer(value);
          setIncorrect(false);
        }}
      />
      {incorrect && <Text style={styles.error}>Попробуй ещё раз.</Text>}
      <Button
        label="Продолжить"
        active
        disabled={!answer.trim()}
        onPress={() => {
          if (Number(answer) !== left + right) {
            setIncorrect(true);
            return;
          }
          setAnswer('');
          if (step + 1 < questions.length) setStep(step + 1);
          else
            setData((current) => ({
              ...current,
              morningDays: [
                ...new Set([...(current.morningDays ?? []), today]),
              ],
            }));
        }}
      />
      <Button
        label="Пропустить"
        onPress={() => {
          setStep(undefined);
          setAnswer('');
          setIncorrect(false);
        }}
      />
    </Card>
  );
}
