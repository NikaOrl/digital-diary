import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../ui/components';
import { styles } from '../ui/styles';

const selector = 'meta[name="diary-version"]';

export function UpdateBanner({ canUpdate }: { canUpdate: boolean }) {
  const [available, setAvailable] = useState<string>();
  useEffect(() => {
    const current = document.querySelector<HTMLMetaElement>(selector)?.content;
    if (!current) return;
    let checking: AbortController | undefined;
    async function check() {
      if (document.hidden || checking) return;
      const controller = new AbortController();
      checking = controller;
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const url = new URL('version.json', document.baseURI);
        url.searchParams.set('t', String(Date.now()));
        const response = await fetch(url, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const { version } = await response.json();
        if (typeof version === 'string' && /^[a-f0-9]{40}$/.test(version)) {
          setAvailable(version === current ? undefined : version);
        }
      } catch {
        // A failed background check must not interrupt the diary.
      } finally {
        clearTimeout(timeout);
        checking = undefined;
      }
    }
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('online', check);
    const interval = setInterval(check, 10 * 60 * 1000);
    return () => {
      checking?.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('online', check);
    };
  }, []);

  return available && canUpdate ? (
    <ReleasePrompt key={available} version={available} />
  ) : null;
}

function ReleasePrompt({ version }: { version: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const updating = useRef<AbortController | null>(null);

  useEffect(() => () => updating.current?.abort(), []);
  async function update() {
    if (updating.current) return;
    const controller = new AbortController();
    updating.current = controller;
    setBusy(true);
    setFailed(false);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('release', version);
      // Verify the new HTML before leaving the working page, even on a flaky connection.
      const response = await fetch(url, {
        cache: 'reload',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Release unavailable');
      const html = await response.text();
      if (!html.includes(`name="diary-version" content="${version}"`))
        throw new Error('Release not ready');
      url.hash = window.location.hash;
      window.location.replace(url.href);
    } catch {
      setFailed(true);
      setBusy(false);
    } finally {
      clearTimeout(timeout);
      updating.current = null;
    }
  }

  return (
    <View style={local.banner}>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.buttonLabel, local.message]}
      >
        {failed
          ? 'Не удалось загрузить обновление. Попробуй ещё раз.'
          : 'Доступна новая версия'}
      </Text>
      <Button
        active
        disabled={busy}
        label={busy ? 'Загрузка…' : 'Обновить'}
        onPress={() => void update()}
      />
    </View>
  );
}

const local = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 620,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
    backgroundColor: '#E3EEDF',
    borderRadius: 14,
    marginTop: 8,
  },
  message: { flex: 1 },
});
