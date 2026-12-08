import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { cloudConfigured } from './src/data/supabase';
import { useLocalDiary } from './src/data/useLocalDiary';
import { DiaryRouterProvider } from './src/navigation/DiaryRouter';
import { CloudDiary } from './src/screens/CloudDiary';
import { DiaryScreen } from './src/screens/DiaryScreen';
import { TabletControlsProvider } from './src/ui/TouchPressable';

function LocalDiary() {
  return <DiaryScreen {...useLocalDiary()} />;
}

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const font = document.createElement('style');
    font.textContent = `
      #diary-section-scroll { overflow-anchor: none; scrollbar-gutter: stable; }
      #diary-page-header { overflow: hidden; scrollbar-gutter: stable; }
      @font-face {
        font-family: Manrope;
        src: url("./fonts/Manrope.ttf") format("truetype");
        font-weight: 200 800;
        font-display: swap;
      }
      @font-face {
        font-family: Lora;
        src: url("./fonts/Lora-Italic.ttf") format("truetype");
        font-weight: 400 700;
        font-style: italic;
        font-display: swap;
      }
    `;
    document.head.appendChild(font);
    return () => {
      font.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <TabletControlsProvider>
        <DiaryRouterProvider>
          {cloudConfigured ? <CloudDiary /> : <LocalDiary />}
        </DiaryRouterProvider>
      </TabletControlsProvider>
    </SafeAreaProvider>
  );
}
