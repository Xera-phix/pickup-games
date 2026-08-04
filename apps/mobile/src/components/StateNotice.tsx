import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import { type AccessibilityRole, StyleSheet, Text, View } from 'react-native';

import { MotionPressable } from '@/components/ui/MotionPressable';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type StateNoticeProps = {
  title: string;
  body: string;
  tone?: 'info' | 'success' | 'error';
  accessibilityRole?: AccessibilityRole;
  actionLabel?: string;
  onAction?: () => void;
};

export function StateNotice({ title, body, tone = 'info', accessibilityRole = 'summary', actionLabel, onAction }: StateNoticeProps) {
  const Icon = tone === 'success' ? CircleCheck : tone === 'error' ? CircleAlert : Info;
  const toneStyle = tone === 'success' ? styles.success : tone === 'error' ? styles.error : styles.info;
  const iconColor = tone === 'success' ? colors.green : tone === 'error' ? colors.danger : colors.teal;

  return (
    <View style={[styles.notice, toneStyle]}>
      <Icon color={iconColor} size={20} strokeWidth={2.3} />
      <View style={styles.copy}>
        <View accessible accessibilityLiveRegion={accessibilityRole === 'alert' ? 'assertive' : 'polite'} accessibilityRole={accessibilityRole} style={styles.message}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
        {actionLabel && onAction ? (
          <MotionPressable accessibilityRole="button" onPress={onAction} pressedOpacity={0.72} pressedScale={0.98}>
            <Text style={styles.action}>{actionLabel}</Text>
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderRadius: radii.medium },
  info: { borderColor: colors.teal, backgroundColor: colors.tealSoft },
  success: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  error: { borderColor: colors.danger, backgroundColor: colors.coralSoft },
  copy: { minWidth: 0, flex: 1, gap: 3 },
  message: { gap: 3 },
  title: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14, lineHeight: 19 },
  body: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  action: { minHeight: 30, paddingTop: 5, color: colors.blue, fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
});