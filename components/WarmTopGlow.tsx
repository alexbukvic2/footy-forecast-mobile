import { LinearGradient } from 'expo-linear-gradient';

type Props = { height?: number };

export function WarmTopGlow({ height = 420 }: Props) {
  return (
    <LinearGradient
      colors={['rgba(216,107,61,0.18)', 'rgba(216,107,61,0.09)', 'rgba(216,107,61,0)']}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      dither={true}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}
      pointerEvents="none"
    />
  );
}
