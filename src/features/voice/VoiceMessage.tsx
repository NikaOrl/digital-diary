import type { ComponentType } from 'react';

import type { PrepareVoiceAction } from '../../planning/voiceActions';

export const VoiceMessage: ComponentType<{
  context: string;
  prepareAction: PrepareVoiceAction;
  iconOnly: boolean;
  defaultListName?: string;
}> = () => null;
