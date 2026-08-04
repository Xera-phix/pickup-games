import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { getMotionDuration, motionBezier, motionDurations } from '@/theme/motion';

type MotionPressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  pressedScale?: number;
  pressedOpacity?: number;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({
  onPressIn,
  onPressOut,
  pressedOpacity = 0.88,
  pressedScale = 0.98,
  style,
  unstable_pressDelay = 0,
  ...props
}: MotionPressableProps) {
  const reducedMotion = useReducedMotion();
  const pressed = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 1 - pressed.value * (1 - pressedOpacity),
    transform: [{ scale: 1 - pressed.value * (1 - pressedScale) }],
  }));

  function animatePressedState(value: number, duration: number) {
    pressed.value = withTiming(value, {
      duration: getMotionDuration(reducedMotion, duration),
      easing: Easing.bezier(...motionBezier),
      reduceMotion: ReduceMotion.System,
    });
  }

  const pressDelayProps = Platform.OS === 'web'
    ? { delayPressIn: unstable_pressDelay }
    : { unstable_pressDelay };

  return (
    <AnimatedPressable
      {...props}
      {...pressDelayProps}
      onPressIn={(event) => {
        animatePressedState(1, motionDurations.pressIn);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animatePressedState(0, motionDurations.pressOut);
        onPressOut?.(event);
      }}
      style={[style, animatedStyle]}
    />
  );
}