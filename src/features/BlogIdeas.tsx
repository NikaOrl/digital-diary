import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import { id, type Idea, saveItem } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const emptyIdea: Idea = { id: '', title: '', link: '', notes: '' };

function webLink(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function BlogIdeas({
  ideas,
  setData,
}: {
  ideas: Idea[];
  setData: UpdateDiary;
}) {
  const [draft, setDraft] = useState(emptyIdea);
  const [error, setError] = useState('');
  const update = (values: Partial<Idea>) =>
    setDraft((current) => ({ ...current, ...values }));

  return (
    <Card title="Банк идей">
      <TextInput
        accessibilityLabel="Название идеи"
        placeholder="Что снять или написать?"
        style={styles.input}
        value={draft.title}
        onChangeText={(title) => update({ title })}
      />
      <TextInput
        accessibilityLabel="Ссылка на источник"
        placeholder="Ссылка на ролик или пост"
        autoCapitalize="none"
        keyboardType="url"
        style={styles.input}
        value={draft.link}
        onChangeText={(link) => update({ link })}
      />
      <TextInput
        accessibilityLabel="Заметки к идее"
        placeholder="Что хочется взять в свою публикацию?"
        multiline
        style={[styles.input, styles.multiline]}
        value={draft.notes}
        onChangeText={(notes) => update({ notes })}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <View style={styles.row}>
        <Button
          label={draft.id ? 'Сохранить идею' : 'Добавить идею'}
          active
          disabled={!draft.title.trim()}
          onPress={() => {
            const link = draft.link.trim();
            if (link && !webLink(link)) {
              setError('Укажи полную ссылку, которая начинается с https://.');
              return;
            }
            const idea = {
              ...draft,
              id: draft.id || id(),
              title: draft.title.trim(),
              link,
            };
            setData((current) => ({
              ...current,
              ideas: saveItem(current.ideas ?? [], idea),
            }));
            setDraft(emptyIdea);
            setError('');
          }}
        />
        {!!draft.id && (
          <Button
            label="Отмена"
            onPress={() => {
              setDraft(emptyIdea);
              setError('');
            }}
          />
        )}
      </View>
      {ideas.map((idea) => (
        <View key={idea.id} style={styles.task}>
          <Text style={styles.heading}>{idea.title}</Text>
          {!!idea.notes && (
            <Text selectable style={styles.muted}>
              {idea.notes}
            </Text>
          )}
          <View style={styles.row}>
            {webLink(idea.link) && (
              <Button
                label="Открыть источник"
                onPress={() => {
                  void Linking.openURL(idea.link).catch(() =>
                    setError('Не удалось открыть источник.'),
                  );
                }}
              />
            )}
            <Button label="Править" onPress={() => setDraft(idea)} />
            <Button
              label="Удалить"
              onPress={() => {
                setData((current) => ({
                  ...current,
                  ideas: (current.ideas ?? []).filter(
                    (item) => item.id !== idea.id,
                  ),
                }));
                if (draft.id === idea.id) setDraft(emptyIdea);
              }}
            />
          </View>
        </View>
      ))}
    </Card>
  );
}
