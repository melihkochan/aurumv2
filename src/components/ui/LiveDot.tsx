import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/theme/colors';

interface LiveDotProps {
  active?: boolean;
  size?: number;
}

/** Canlı kur akışı için yumuşak nefes alan yeşil aktiflik göstergesi. */
export function LiveDot({ active = true, size = 7 }: LiveDotProps) {
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!active || reduced) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.28, { duration: 950, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 950, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [active, reduced, pulse]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: active ? pulse.value * 0.42 : 0,
    transform: [{ scale: active ? 1 + (1 - pulse.value) * 0.85 : 1 }],
  }));

  const box = size + 6;
  const color = active ? c.pos : c.neutral;

  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      {active ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: box,
              height: box,
              borderRadius: box / 2,
              backgroundColor: color,
            },
            haloStyle,
          ]}
        />
      ) : null}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}
