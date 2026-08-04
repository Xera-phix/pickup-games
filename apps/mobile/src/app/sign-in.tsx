import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useIdentity, type OAuthProvider } from '@/auth/AuthProvider';
import { PickupMark } from '@/components/brand/PickupMark';
import { FormField } from '@/components/forms/FormField';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, spacing } from '@/theme/tokens';

type PendingAction = 'email' | OAuthProvider | null;

export default function SignInScreen() {
  const { signInWithEmail, signInWithOAuth } = useIdentity();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [sentTo, setSentTo] = useState<string>();
  const [requestError, setRequestError] = useState<{ title: string; body: string }>();

  async function sendMagicLink() {
    const normalizedEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setEmailError('Enter a valid email address.');
      return;
    }

    setEmailError(undefined);
    setRequestError(undefined);
    setPendingAction('email');
    try {
      await signInWithEmail(normalizedEmail);
      setSentTo(normalizedEmail);
    } catch {
      setRequestError({
        title: 'Sign-in link not sent',
        body: 'Try again in a moment. If the problem continues, use Google or Apple.',
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function continueWith(provider: OAuthProvider) {
    setRequestError(undefined);
    setPendingAction(provider);
    try {
      await signInWithOAuth(provider);
    } catch {
      const providerName = provider === 'google' ? 'Google' : 'Apple';
      setRequestError({
        title: `${providerName} sign-in could not start`,
        body: 'Try again, or use an email sign-in link instead.',
      });
    } finally {
      setPendingAction(null);
    }
  }

  const busy = pendingAction !== null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.brand}>
            <PickupMark size={38} />
            <Text style={styles.brandName}>Pickup Games</Text>
          </View>

          <View style={styles.intro}>
            <Text accessibilityRole="header" style={styles.title}>Find your next table.</Text>
            <Text style={styles.body}>Sign in to join nearby games, message your table, or host one of your own.</Text>
          </View>

          <View style={styles.emailForm}>
            <FormField
              label="Email address"
              value={email}
              error={emailError}
              onChangeText={(value) => {
                setEmail(value);
                if (emailError) setEmailError(undefined);
              }}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={sendMagicLink}
            />
            <ActionButton
              label="Email me a sign-in link"
              icon={<Mail color={colors.surface} size={19} />}
              loading={pendingAction === 'email'}
              disabled={busy}
              onPress={sendMagicLink}
            />
          </View>

          {sentTo ? (
            <StateNotice
              tone="success"
              title="Check your email"
              body={`Open the sign-in link sent to ${sentTo} on this device.`}
            />
          ) : null}
          {requestError ? <StateNotice tone="error" title={requestError.title} body={requestError.body} /> : null}

          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.rule} />
          </View>

          <View style={styles.providers}>
            <ActionButton
              variant="secondary"
              label="Continue with Google"
              loading={pendingAction === 'google'}
              disabled={busy}
              onPress={() => continueWith('google')}
            />
            <ActionButton
              variant="secondary"
              label="Continue with Apple"
              loading={pendingAction === 'apple'}
              disabled={busy}
              onPress={() => continueWith('apple')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  content: { width: '100%', maxWidth: 480, flexGrow: 1, alignSelf: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.md, paddingVertical: spacing.xl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandName: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 25 },
  intro: { gap: spacing.xs },
  title: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 36 },
  body: { maxWidth: 430, color: colors.inkMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  emailForm: { gap: spacing.sm },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rule: { height: 1, flex: 1, backgroundColor: colors.border },
  dividerText: { color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  providers: { gap: spacing.sm },
});