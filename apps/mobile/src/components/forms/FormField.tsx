import { forwardRef } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { colors, fonts, radii, spacing } from '@/theme/tokens';

type FormFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  hint?: string;
};

export const FormField = forwardRef<TextInput, FormFieldProps>(function FormField(
  { label, error, hint, multiline, ...inputProps },
  ref,
) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error}
        multiline={multiline}
        placeholderTextColor={colors.inkMuted}
        style={[styles.input, multiline && styles.multiline, error && styles.inputError]}
        {...inputProps}
      />
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: { gap: 5 },
  label: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  hint: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  input: { minHeight: 48, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.medium, backgroundColor: colors.surface, color: colors.ink, fontFamily: fonts.body, fontSize: 15 },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger, backgroundColor: colors.coralSoft },
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
});