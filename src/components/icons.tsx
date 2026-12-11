import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconProps = {
  size?: number;
  color?: string;
};

function Icon({ size = 24, children }: { size?: number; children: ReactNode }) {
  return (
    <Svg height={size} viewBox="0 0 24 24" width={size}>
      {children}
    </Svg>
  );
}

const stroke = (color: string) => ({
  fill: 'none',
  stroke: color,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  strokeWidth: 2,
});

export function HeartIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path
        d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2 0 3.6 1.1 5.4 3.2 1.8-2.1 3.4-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"
        fill={color}
      />
    </Icon>
  );
}

export function DropIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M12 2.5c3.6 4.3 6.5 7.7 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 10.2 8.4 6.8 12 2.5z" fill={color} />
    </Icon>
  );
}

export function ThermometerIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z" {...stroke(color)} />
      <Circle cx={12} cy={17.5} fill={color} r={1.6} />
    </Icon>
  );
}

export function PulseIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M2 12h4l2.5-6 4 12 2.5-6H22" {...stroke(color)} />
    </Icon>
  );
}

// A medical cross, for regeneration.
export function RegenIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path
        d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z"
        fill={color}
        stroke={color}
        strokeLinejoin="round"
        strokeWidth={1.5}
      />
    </Icon>
  );
}

export function MoonIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" fill={color} />
    </Icon>
  );
}

export function FlameIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path
        d="M12 22c4 0 7-2.8 7-6.7 0-3.6-2.4-5.5-3.7-8.3-.6 1.7-1.6 2.8-2.8 3.4C12.2 7.5 11.6 4.8 10 2c-.4 3-2.2 4.6-3.6 6.5C5.2 10.2 5 12.8 5 15.3 5 19.2 8 22 12 22z"
        fill={color}
      />
    </Icon>
  );
}

export function CubeIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M12 2.8l8 4.4v9.6l-8 4.4-8-4.4V7.2l8-4.4z" {...stroke(color)} />
      <Path d="M4.4 7.4L12 11.8l7.6-4.4M12 11.8v9" {...stroke(color)} />
    </Icon>
  );
}

export function ChevronIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M9 5l7 7-7 7" {...stroke(color)} />
    </Icon>
  );
}

export function PlayIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M7.5 4.8v14.4a.8.8 0 0 0 1.2.7l11.4-7.2a.8.8 0 0 0 0-1.4L8.7 4.1a.8.8 0 0 0-1.2.7z" fill={color} />
    </Icon>
  );
}

export function StopIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Rect fill={color} height={12} rx={2.5} width={12} x={6} y={6} />
    </Icon>
  );
}

export function BoltIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M13 2L4.5 13.5h6.2L10 22l9.5-12h-6.4L13 2z" fill={color} />
    </Icon>
  );
}

export function MenuIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M4 8h16M4 16h10" {...stroke(color)} />
    </Icon>
  );
}

export function SlidersIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" {...stroke(color)} />
      <Circle cx={16} cy={7} r={2.4} {...stroke(color)} />
      <Circle cx={8} cy={17} r={2.4} {...stroke(color)} />
    </Icon>
  );
}

export function RingIcon({ size, color = '#fff' }: IconProps) {
  return (
    <Icon size={size}>
      <Circle cx={12} cy={12} r={8} {...stroke(color)} />
      <Circle cx={12} cy={12} r={4.2} {...stroke(color)} />
    </Icon>
  );
}
