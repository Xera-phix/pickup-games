import { Tabs } from 'expo-router';
import { Dices, MessageCircle, Settings, UserRound, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import type { ColorValue } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, fonts } from '@/theme/tokens';
import { getMotionDuration, motionBezier, motionDurations, motionEasing } from '@/theme/motion';

export function getTabTransitionOptions(reducedMotion: boolean) {
  if (reducedMotion) {
    return { animation: 'none' as const };
  }

  return {
    animation: 'shift' as const,
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: motionDurations.tab, easing: motionEasing },
    },
  };
}

export function AppTabs() {
  const reducedMotion = useReducedMotion();

  return (
    <Tabs
      screenOptions={{
        ...getTabTransitionOptions(reducedMotion),
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        tabBarStyle: { height: 68, paddingTop: 6, borderTopColor: colors.border, backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Games', tabBarIcon: (props) => <MotionTabIcon icon={Dices} {...props} /> }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: (props) => <MotionTabIcon icon={MessageCircle} {...props} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: (props) => <MotionTabIcon icon={UserRound} {...props} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: (props) => <MotionTabIcon icon={Settings} {...props} /> }} />
    </Tabs>
  );
}

function MotionTabIcon({ color, focused, icon: Icon, size }: { color: ColorValue; focused: boolean; icon: LucideIcon; size: number }) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(focused ? 1 : 0, {
      duration: getMotionDuration(reducedMotion, motionDurations.tab),
      easing: Easing.bezier(...motionBezier),
      reduceMotion: ReduceMotion.System,
    });
  }, [focused, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.86 + progress.value * 0.14,
    transform: [
      { translateY: -2 * progress.value },
      { scale: 1 + 0.08 * progress.value },
    ],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Icon color={color} size={size} strokeWidth={2.2} />
    </Animated.View>
  );
}