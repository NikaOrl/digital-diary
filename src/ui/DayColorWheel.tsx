import { useId } from 'react';
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

const radius = 48;
const origin = 50;

function point(angle: number) {
  return `${origin + radius * Math.cos(angle)} ${origin + radius * Math.sin(angle)}`;
}

export function DayColorWheel({
  colors,
  center = true,
}: {
  colors: readonly string[];
  center?: boolean;
}) {
  const gradient = `habit-shade-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const step = (2 * Math.PI) / colors.length;
  const start = -Math.PI / 2;

  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden>
      <Defs>
        <RadialGradient id={gradient} cx="45%" cy="35%" r="65%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.65} />
          <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity={0.08} />
          <Stop offset="1" stopColor="#263F32" stopOpacity={0.21} />
        </RadialGradient>
      </Defs>
      {colors.length === 1 ? (
        <Circle cx={origin} cy={origin} r={radius} fill={colors[0]} />
      ) : (
        colors.map((color, index) => (
          <Path
            key={index}
            d={`M 50 50 L ${point(start + step * index)} A 48 48 0 0 1 ${point(start + step * (index + 1))} Z`}
            fill={color}
            stroke="#FFFFFF"
            strokeOpacity={center ? 0.75 : 0.35}
            strokeWidth={center ? 3 : 1}
          />
        ))
      )}
      <Circle cx={origin} cy={origin} r={radius} fill={`url(#${gradient})`} />
      {center && <Circle cx={origin} cy={origin} r={31} fill="#FBFAF4" />}
    </Svg>
  );
}
