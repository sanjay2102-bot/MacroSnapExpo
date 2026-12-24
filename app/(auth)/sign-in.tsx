import { View, Text, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  GoogleSignInConfiguredButton,
  GoogleSignInUnconfiguredButton,
  isGoogleSignInConfigured,
} from '@/components/GoogleSignInButton';

export default function SignInScreen() {
  const router = useRouter();
  const { signIn, signInWithGoogle, ensureGuestSession } = useAppContext();
  const theme = useThemeTokens();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: { padding: t.layout.screenPaddingHorizontal, flexGrow: 1, justifyContent: 'center', gap: t.spacing[3] },
    logo: { alignItems: 'center' as const, marginBottom: t.spacing[3] },
    logoText: { fontSize: 30, fontWeight: '800' as const, color: t.colors.primary, letterSpacing: -0.5 },
    tagline: { color: t.colors.textSecondary, fontSize: 14, marginTop: 4 },
    orDivider: { flexDirection: 'row' as const, alignItems: 'center' as const, marginVertical: t.spacing[2] },
    orLine: { flex: 1, height: 1, backgroundColor: t.colors.borderLight },
    orText: { paddingHorizontal: t.spacing[2], color: t.colors.textTertiary, fontSize: 12 },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, fontSize: 13 },
    linkRow: { alignItems: 'center' as const, marginTop: t.spacing[1] },
    linkText: { color: t.colors.primary, fontWeight: '600' as const, fontSize: 14 },
    muted: { color: t.colors.textSecondary, fontSize: 13, textAlign: 'center' as const },
  }));

  const finish = () => router.replace('/(tabs)/dashboard');

  const handleSignIn = async () => {
    if (loading) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      finish();
    } catch (err: any) {
      setError(err?.message ?? 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleToken = async (idToken: string) => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle(idToken);
      finish();
    } catch (err: any) {
      setError(err?.message ?? 'Google sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  // Create the local device profile first; without it, entries are shown but
  // never saved to storage.
  const handleContinueWithoutAccount = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await ensureGuestSession();
      finish();
    } catch (err: any) {
      setError(err?.message ?? 'Could not start a local profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: 'flex-start' }}>
            <Button variant="ghost" size="sm" onPress={() => router.back()} disabled={loading}>
              ‹ Back
            </Button>
          </View>
          <View style={s.logo}>
            <Text style={s.logoText}>MacroSnap</Text>
            <Text style={s.tagline}>Track. Snap. Improve.</Text>
          </View>

          {isGoogleSignInConfigured ? (
            <GoogleSignInConfiguredButton
              onToken={handleGoogleToken}
              onError={(m) => {
                setLoading(false);
                setError(m);
              }}
              disabled={loading}
            />
          ) : (
            <GoogleSignInUnconfiguredButton />
          )}

          <View style={s.orDivider}>
            <View style={s.orLine} />
            <Text style={s.orText}>OR</Text>
            <View style={s.orLine} />
          </View>

          <Input
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            variant="outlined"
          />
          <Input
            label="Password"
            placeholder="Your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            variant="outlined"
            returnKeyType="done"
            onSubmitEditing={handleSignIn}
          />

          {error && (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Button variant="primary" onPress={handleSignIn} loading={loading} fullWidth>
            Sign In
          </Button>

          <View style={s.linkRow}>
            <Button variant="ghost" size="sm" onPress={() => router.push('/(auth)/forgot-password')}>
              Forgot password?
            </Button>
          </View>

          <Button variant="ghost" onPress={() => router.push('/(auth)/register')} fullWidth>
            Don't have an account? Create one
          </Button>

          <Button variant="ghost" size="sm" onPress={handleContinueWithoutAccount} fullWidth disabled={loading}>
            Continue without an account
          </Button>
          <Text style={s.muted}>Your diary works offline on this device either way.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
