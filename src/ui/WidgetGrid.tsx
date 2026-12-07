import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export type Widget = {
  id: string;
  content: ReactNode;
  visible?: boolean;
};

type Size = { width: number; height: number };

const gap = 14;
const minColumnWidth = 280;

export function WidgetGrid({
  widgets,
  columns,
}: {
  widgets: readonly Widget[];
  columns: number;
}) {
  const [width, setWidth] = useState(0);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const visible = widgets.filter((widget) => widget.visible !== false);
  const fittingColumns = Math.floor((width + gap) / (minColumnWidth + gap));
  const columnCount = Math.max(1, Math.min(columns, fittingColumns));
  const columnWidth = (width - gap * (columnCount - 1)) / columnCount;
  const ready =
    columnCount > 1 &&
    columnWidth > 0 &&
    visible.every(
      ({ id }) => Math.abs((sizes[id]?.width ?? 0) - columnWidth) < 1,
    );
  const offsets = Array<number>(columnCount).fill(0);

  // Keep widgets in source order for focus and reuse. Place each one in the
  // shortest column so opening a card moves only the widgets below it.
  const positions = ready
    ? visible.map(({ id }) => {
        const top = Math.min(...offsets);
        const column = offsets.indexOf(top);
        offsets[column] += sizes[id].height + gap;
        return { top, left: column * (columnWidth + gap) };
      })
    : [];
  const height = Math.max(0, Math.max(...offsets) - gap);

  return (
    <View
      style={[grid.container, ready && { height }]}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {visible.map((widget, index) => {
        const position = positions[index];
        return (
          <View
            key={widget.id}
            style={[
              columnWidth > 0 && { width: columnWidth },
              position && { ...position, position: 'absolute' },
            ]}
            onLayout={({ nativeEvent: { layout } }) => {
              const { width: nextWidth, height: nextHeight } = layout;
              setSizes((current) => {
                const existing = current[widget.id];
                if (
                  existing?.width === nextWidth &&
                  existing.height === nextHeight
                ) {
                  return current;
                }
                return {
                  ...current,
                  [widget.id]: { width: nextWidth, height: nextHeight },
                };
              });
            }}
          >
            {widget.content}
          </View>
        );
      })}
    </View>
  );
}

const grid = StyleSheet.create({
  container: { width: '100%', position: 'relative', gap },
});
