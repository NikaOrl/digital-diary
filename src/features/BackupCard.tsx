import { useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';

import { decode, type Diary } from '../../diary';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

export function BackupCard({
  data,
  replace,
}: {
  data: Diary;
  replace: (diary: Diary) => void;
}) {
  const [error, setError] = useState('');
  const [json, setJson] = useState('');
  const [show, setShow] = useState(false);
  const [restore, setRestore] = useState<Diary>();
  const importAttempt = useRef(0);
  const filesAvailable =
    Platform.OS === 'web' && typeof document !== 'undefined';

  function edit(value: string) {
    importAttempt.current++;
    setJson(value);
    setRestore(undefined);
    setError('');
  }

  function check(raw: string) {
    try {
      setRestore(decode(raw));
      setError('');
    } catch {
      setRestore(undefined);
      setError('Не удалось прочитать копию. Проверь JSON дневника.');
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'digital-diary.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function pickFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const attempt = ++importAttempt.current;
      setRestore(undefined);
      setError('');
      try {
        const raw = await file.text();
        if (attempt !== importAttempt.current) return;
        setJson(raw);
        setShow(true);
        check(raw);
      } catch {
        if (attempt === importAttempt.current)
          setError('Не удалось открыть файл.');
      }
    };
    input.click();
  }

  return (
    <Card title="Резервная копия">
      <Text style={styles.muted}>
        Сохрани записи или восстанови их из JSON.
      </Text>
      <View style={styles.row}>
        {filesAvailable && (
          <>
            <Button label="Экспорт" onPress={download} />
            <Button label="Импорт" onPress={pickFile} />
          </>
        )}
        <Button
          label={show ? 'Скрыть JSON' : 'Показать JSON'}
          onPress={() => {
            if (!show) edit(JSON.stringify(data, null, 2));
            setShow(!show);
          }}
        />
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {show && (
        <>
          <TextInput
            multiline
            style={[styles.input, styles.multiline]}
            accessibilityLabel="JSON дневника"
            value={json}
            onChangeText={edit}
          />
          <Button
            label="Проверить копию"
            disabled={!json.trim()}
            onPress={() => check(json)}
          />
          {restore && (
            <Button
              label="Заменить записи этой копией"
              active
              onPress={() => {
                replace(restore);
                edit('');
                setShow(false);
              }}
            />
          )}
        </>
      )}
    </Card>
  );
}
