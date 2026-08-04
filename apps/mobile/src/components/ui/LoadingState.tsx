import { LoaderCircle } from 'lucide-react-native';
import { type ReactNode, useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { PickupMark } from '@/components/brand/PickupMark';
import { loadingDurations, motionEasing } from '@/theme/motion';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type LoadingStateProps = {
  label: string;
  compact?: boolean;
};

type SkeletonProps = {
  rows?: number;
};

type LoadingIndicatorProps = {
  color?: string;
  size?: number;
};

export function LoadingState({ label, compact = false }: LoadingStateProps) {
  return (
    <View accessible accessibilityLabel={label} accessibilityRole="progressbar" style={[styles.state, compact && styles.stateCompact]}>
      <LoadingPulse style={styles.markWrap}>
        <PickupMark size={compact ? 28 : 38} />
      </LoadingPulse>
      <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
    </View>
  );
}

export function EventListSkeleton({ rows = 3 }: SkeletonProps) {
  return (
    <View accessible accessibilityLabel="Loading nearby games" accessibilityRole="progressbar">
      <LoadingPulse style={styles.list}>
        {Array.from({ length: rows }, (_, index) => (
          <View
            key={index}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID="event-loading-row"
            style={styles.eventRow}
          >
            <View style={styles.eventArtwork} />
            <View style={styles.eventCopy}>
              <View style={styles.metaLine} />
              <View style={styles.titleLine} />
              <View style={styles.detailLine} />
              <View style={styles.hostLine} />
            </View>
          </View>
        ))}
      </LoadingPulse>
    </View>
  );
}

export function ConversationListSkeleton({ rows = 3 }: SkeletonProps) {
  return (
    <View accessible accessibilityLabel="Loading conversations" accessibilityRole="progressbar">
      <LoadingPulse style={styles.list}>
        {Array.from({ length: rows }, (_, index) => (
          <View
            key={index}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID="conversation-loading-row"
            style={styles.conversationRow}
          >
            <View style={styles.conversationIcon} />
            <View style={styles.conversationCopy}>
              <View style={styles.conversationTitle} />
              <View style={styles.conversationMeta} />
            </View>
          </View>
        ))}
      </LoadingPulse>
    </View>
  );
}

export function LoadingIndicator({ color = colors.surface, size = 18 }: LoadingIndicatorProps) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    progress.value = withRepeat(
      withTiming(1, {
        duration: loadingDurations.spinner,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.Never,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(progress);
  }, [progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 360}deg` }],
  }));

  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={animatedStyle}>
      <LoaderCircle color={color} size={size} strokeWidth={2.4} />
    </Animated.View>
  );
}

export function LoadedContent({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      entering={FadeIn.duration(loadingDurations.reveal).easing(motionEasing).reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

function LoadingPulse({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 0.5 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 0.5;
      return;
    }
    progress.value = withRepeat(
      withTiming(1, {
        duration: loadingDurations.pulse / 2,
        easing: Easing.inOut(Easing.quad),
        reduceMotion: ReduceMotion.Never,
      }),
      -1,
      true,
    );
    return () => cancelAnimation(progress);
  }, [progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + progress.value * 0.35,
    transform: [{ scale: 0.985 + progress.value * 0.015 }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  state: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  stateCompact: { minHeight: 132, padding: spacing.md },
  markWrap: { alignItems: 'center', justifyContent: 'center' },
  label: { maxWidth: 260, textAlign: 'center', color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  labelCompact: { fontSize: 13, lineHeight: 18 },
  list: { gap: spacing.sm },
  eventRow: { height: 152, flexDirection: 'row', overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  eventArtwork: { width: 118, backgroundColor: colors.tealSoft },
  eventCopy: { minWidth: 0, flex: 1, gap: spacing.xs, padding: spacing.sm },
  metaLine: { width: '58%', height: 12, borderRadius: radii.small, backgroundColor: colors.coralSoft },
  titleLine: { width: '88%', height: 18, borderRadius: radii.small, backgroundColor: colors.border },
  detailLine: { width: '68%', height: 11, borderRadius: radii.small, backgroundColor: colors.border },
  hostLine: { width: '76%', height: 24, marginTop: 'auto', borderRadius: radii.pill, backgroundColor: colors.tealSoft },
  conversationRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  conversationIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.tealSoft },
  conversationCopy: { minWidth: 0, flex: 1, gap: spacing.xs },
  conversationTitle: { width: '74%', height: 16, borderRadius: radii.small, backgroundColor: colors.border },
  conversationMeta: { width: '52%', height: 11, borderRadius: radii.small, backgroundColor: colors.border },
});