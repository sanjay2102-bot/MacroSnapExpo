import { View, Text, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  GoogleSignInConfiguredButton,
  GoogleSignInUnconfiguredButton,
  isGoogleSignInConfigured,
} from '@/components/GoogleSignInButton';

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp, signInWithGoogle } = useAppContext();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: { padding: t.layout.screenPaddingHorizontal, flexGrow: 1, justifyContent: 'center', gap: t.spacing[3], paddingVertical: t.spacing[6] },
    logo: { alignItems: 'center' as const, marginBottom: t.spacing[2] },
    logoText: { fontSize: 30, fontWeight: '800' as const, color: t.colors.primary, letterSpacing: -0.5 },
    tagline: { color: t.colors.textSecondary, fontSize: 14, marginTop: 4 },
    orDivider: { flexDirection: 'row' as const, alignItems: 'center' as const, marginVertical: t.spacing[2] },
    orLine: { flex: 1, height: 1, backgroundColor: t.colors.borderLight },
    orText: { paddingHorizontal: t.spacing[2], color: t.colors.textTertiary, fontSize: 12 },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, fontSize: 13 },
  }));

  const finish = () => router.replace('/(tabs)/dashboard');

  const handleSignUp = async () => {
    if (loading) return;
    setError(null);
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setError('Please fill in all fields.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim());
      finish();
    } catch (err: any) {
      setError(err?.message ?? 'Registration failed.');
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
            <Text style={s.logoText}>Create Account</Text>
            <Text style={s.tagline}>Save your progress with MacroSnap</Text>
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

          <Input label="Name" placeholder="Your name" value={name} onChangeText={setName} autoCapitalize="words" variant="outlined" />
          <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" variant="outlined" />
          <Input label="Password" placeholder="At least 6 characters" value={password} onChangeText={setPassword} secureTextEntry variant="outlined" />
          <Input label="Confirm Password" placeholder="Repeat your password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry variant="outlined" returnKeyType="done" onSubmitEditing={handleSignUp} />

          {error && (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Button variant="primary" onPress={handleSignUp} loading={loading} fullWidth>
            Create Account
          </Button>

          <Button variant="ghost" onPress={() => router.replace('/(auth)/sign-in')} fullWidth disabled={loading}>
            Already have an account? Sign In
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
