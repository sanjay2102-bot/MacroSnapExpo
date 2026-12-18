import { View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { OnboardingShell } from './_shell';
import { Button } from '@/components/ui/Button';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';

export default function WelcomeScreen() {
  const router = useRouter();
  const theme = useTheme();

  const themedStyles = useThemedStyles((t) => ({
    iconWrap: {
      alignItems: 'center' as const,
      marginBottom: t.spacing[4],
    },
    iconCircle: {
      width: 96,
      height: 96,
      borderRadius: 28,
      backgroundColor: t.colors.primaryLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    sub: { ...t.typography.bodyLarge, color: t.colors.textSecondary, textAlign: 'center' as const, marginTop: t.spacing[2] },
    footer: { paddingHorizontal: t.layout.screenPaddingHorizontal, paddingVertical: t.spacing[4] },
  }));

  return (
    <OnboardingShell step={0} title="Welcome to MacroSnap" subtitle="Track your calories and macros with AI-powered food analysis">
      <View style={themedStyles.iconWrap}>
        <View style={themedStyles.iconCircle}>
          <MaterialCommunityIcons name="fire" size={48} color={theme.colors.primary} />
        </View>
      </View>
      <Text style={themedStyles.sub}>
        Snap a photo of your meal and get instant nutrition estimates. Set goals, log weight, and watch your progress.
      </Text>
      <View style={themedStyles.footer}>
        <Button variant="primary" onPress={() => router.push('/(onboarding)/age')} fullWidth>
          Get Started
        </Button>
        <Button variant="ghost" onPress={() => router.push('/(auth)/sign-in')} fullWidth style={{ marginTop: 8 }}>
          I already have an account
        </Button>
      </View>
    </OnboardingShell>
  );
}
