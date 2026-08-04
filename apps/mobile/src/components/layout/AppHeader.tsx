import { ArrowLeft, Pencil, Plus } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PickupMark } from '@/components/brand/PickupMark';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type AppHeaderProps = {
  title: string;
  eyebrow?: string;
  onBack?: () => void;
  onCreate?: () => void;
  onEdit?: () => void;
};

export function AppHeader({ title, eyebrow, onBack, onCreate, onEdit }: AppHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.identity}>
        {onBack ? (
          <MotionPressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} pressedScale={0.96} style={styles.iconButton}>
            <ArrowLeft color={colors.ink} size={22} strokeWidth={2.4} />
          </MotionPressable>
        ) : (
          <PickupMark />
        )}
        <View style={styles.copy}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          <Text numberOfLines={2} style={styles.title}>{title}</Text>
        </View>
      </View>
      {onCreate ? (
        <MotionPressable accessibilityRole="button" accessibilityLabel="Host a game" onPress={onCreate} pressedScale={0.97} style={styles.createButton}>
          <Plus color={colors.ink} size={18} strokeWidth={2.7} />
          <Text style={styles.createText}>Host</Text>
        </MotionPressable>
      ) : onEdit ? (
        <MotionPressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={onEdit} pressedScale={0.96} style={styles.iconButton}>
          <Pencil color={colors.ink} size={19} strokeWidth={2.3} />
        </MotionPressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  identity: { minWidth: 0, flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  copy: { minWidth: 0, flex: 1 },
  eyebrow: { color: colors.teal, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  title: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 31 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  createButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm, borderRadius: radii.medium, backgroundColor: colors.coral },
  createText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14 },
});