import { Vibration } from 'react-native';

export function prepareFocusSignal() {}

export function playFocusSignal() {
  Vibration.vibrate();
}
