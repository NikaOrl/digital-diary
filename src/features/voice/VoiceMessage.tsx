import type { ComponentType } from 'react';

export const VoiceMessage: ComponentType<{
  context: string;
  compact: boolean;
  addTask: (title: string, requestId: string) => void | Promise<void>;
}> = () => null;
