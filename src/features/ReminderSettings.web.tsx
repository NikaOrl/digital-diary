import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import type { CloudSession } from '../data/supabase';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const vapidKey = process.env.EXPO_PUBLIC_DIARY_VAPID_KEY?.trim();
const storageKey = 'digital-diary:push-owner';

function workerUrl() {
  return new URL('diary-push.js', document.baseURI);
}

function supported() {
  return (
    typeof window !== 'undefined' &&
    /Android/i.test(navigator.userAgent) &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(
    new URL('.', workerUrl()),
  );
  return registration?.active?.scriptURL === workerUrl().href
    ? registration.pushManager.getSubscription()
    : null;
}

export async function disableDeviceReminders(session: CloudSession) {
  if (!supported() || localStorage.getItem(storageKey) !== session.ownerId)
    return;
  const subscription = await currentSubscription();
  if (subscription) {
    await session.removePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  }
  localStorage.removeItem(storageKey);
}

export function ReminderSettings({ session }: { session: CloudSession }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const available = supported();

  useEffect(() => {
    if (!available) return;
    let active = true;
    currentSubscription()
      .then((subscription) => {
        if (active)
          setEnabled(
            Boolean(subscription) &&
              localStorage.getItem(storageKey) === session.ownerId,
          );
      })
      .catch(() => {
        if (active) setError('Не удалось проверить уведомления.');
      });
    return () => {
      active = false;
    };
  }, [available, session.ownerId]);

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (enabled) {
        await disableDeviceReminders(session);
        setEnabled(false);
        return;
      }

      if (!vapidKey || (await Notification.requestPermission()) !== 'granted') {
        setError('Разреши уведомления для дневника в настройках Chrome.');
        return;
      }
      await navigator.serviceWorker.register(workerUrl());
      const registration = await navigator.serviceWorker.ready;
      const previous = await registration.pushManager.getSubscription();
      if (previous && localStorage.getItem(storageKey) !== session.ownerId)
        await previous.unsubscribe();
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKey,
      });
      const { p256dh, auth } = subscription.toJSON().keys ?? {};
      if (!p256dh || !auth) throw new Error('Push keys are missing');
      await session.savePushSubscription({
        endpoint: subscription.endpoint,
        p256dh,
        auth,
      });
      localStorage.setItem(storageKey, session.ownerId);
      setEnabled(true);
    } catch {
      setError('Не удалось изменить уведомления. Попробуй ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  if (!available || !vapidKey) return null;
  return (
    <Card title="Уведомления">
      <Text style={styles.muted}>
        Старт дня в 10:00 и итоги в 19:00 по Амстердаму.
      </Text>
      <Button
        label={
          enabled
            ? 'Выключить на этом устройстве'
            : 'Включить на этом устройстве'
        }
        onPress={() => void toggle()}
        disabled={busy}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </Card>
  );
}
