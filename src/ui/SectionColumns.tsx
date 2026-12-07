import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { styles } from './styles';

export function SectionColumns({
  primary,
  secondary,
  secondaryFirstOnNarrow = false,
  primaryWeight = 1,
}: {
  primary: ReactNode;
  secondary: ReactNode;
  secondaryFirstOnNarrow?: boolean;
  primaryWeight?: number;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const reversed = !wide && secondaryFirstOnNarrow;
  const first = reversed ? secondary : primary;
  const second = reversed ? primary : secondary;
  const style = [styles.column, wide && styles.columnWide];

  return (
    <View style={[styles.columns, wide && styles.wideColumns]}>
      {first && (
        <View style={[style, wide && { flex: primaryWeight }]}>{first}</View>
      )}
      {second && <View style={style}>{second}</View>}
    </View>
  );
}
