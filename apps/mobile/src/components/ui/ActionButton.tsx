import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { LoadingIndicator } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
};

export function ActionButton({ label, onPress, icon, variant = 'primary', loading = false, disabled = false }: ActionButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      pressedOpacity={0.9}
      pressedScale={0.975}
      style={[styles.button, styles[variant], isDisabled && styles.disabled]}
    >
      {loading ? <LoadingIndicator color={variant === 'secondary' ? colors.ink : colors.surface} /> : icon}
      <Text style={[styles.label, variant === 'secondary' && styles.secondaryLabel]}>{label}</Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radii.medium },
  primary: { borderColor: colors.coral, backgroundColor: colors.coral },
  secondary: { borderColor: colors.ink, backgroundColor: colors.surface },
  danger: { borderColor: colors.danger, backgroundColor: colors.danger },
  label: { color: colors.surface, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  secondaryLabel: { color: colors.ink },
  disabled: { opacity: 0.5 },
});