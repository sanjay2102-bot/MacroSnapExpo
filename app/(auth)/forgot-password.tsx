import { View, Text, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { requestPasswordReset, resetPassword } from '@/context/AppContext';
import { useThemedStyles } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: { padding: t.layout.screenPaddingHorizontal, flexGrow: 1, justifyContent: 'center', gap: t.spacing[3] },
    title: { fontSize: 26, fontWeight: '800' as const, color: t.colors.textPrimary },
    sub: { fontSize: 14, color: t.colors.textSecondary, lineHeight: 20 },
    infoBox: { backgroundColor: t.colors.primaryLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    infoText: { color: t.colors.textPrimary, fontSize: 13, lineHeight: 19 },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, fontSize: 13 },
    successBox: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    successText: { color: t.colors.success, fontSize: 14, fontWeight: '700' as const },
  }));

  const handleRequest = async () => {
    if (loading) return;
    setError(null);
    setInfo(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setInfo(
        res.devCode
          ? `${res.message} Development code: ${res.devCode}`
          : res.message
      );
      if (res.devCode) setCode(res.devCode);
      setStep('reset');
    } catch (e: any) {
      setError(e?.message || 'Could not start password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (loading) return;
    setError(null);
    if (!code.trim()) return setError('Enter the reset code.');
    if (newPassword.length < 6) return setError('New password must be at least 6 characters.');
    setLoading(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      setStep('done');
    } catch (e: any) {
      setError(e?.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <Text style={s.title}>Reset Password</Text>

          {step === 'request' && (
            <>
              <Text style={s.sub}>
                Enter your account email. The server creates a 6-digit reset code that expires in 15 minutes.
              </Text>
              <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" variant="outlined" />
              {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
              <Button variant="primary" onPress={handleRequest} loading={loading} fullWidth>
                Send Reset Code
              </Button>
            </>
          )}

          {step === 'reset' && (
            <>
              {info && <View style={s.infoBox}><Text style={s.infoText}>{info}</Text></View>}
              <Text style={s.sub}>Email delivery is not configured on this server yet. Check the server log for the code during testing.</Text>
              <Input label="Reset code" placeholder="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" variant="outlined" />
              <Input label="New password" placeholder="At least 6 characters" value={newPassword} onChangeText={setNewPassword} secureTextEntry variant="outlined" />
              {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
              <Button variant="primary" onPress={handleReset} loading={loading} fullWidth>
                Reset Password
              </Button>
            </>
          )}

          {step === 'done' && (
            <>
              <View style={s.successBox}>
                <Text style={s.successText}>Password reset. You can sign in with your new password.</Text>
              </View>
              <Button variant="primary" onPress={() => router.replace('/(auth)/sign-in')} fullWidth>
                Go to Sign In
              </Button>
            </>
          )}

          {step !== 'done' && (
            <Button variant="ghost" onPress={() => router.back()} fullWidth>
              Back to Sign In
            </Button>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
