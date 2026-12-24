import { View, Text, ActivityIndicator } from 'react-native';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppContext } from '@/context/AppContext';
import { calculateDailyCalories, calculateMacroTargets, buildDailyGoal, toISODate } from '@/utils/nutrition';
import { OnboardingShell } from './_shell';
import { Card } from '@/components/ui/Card';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';

const ONBOARDING_KEY = '@onboarding_complete';

export default function CompletedScreen() {
  const router = useRouter();
  const { state, setUserProfile, setDailyGoal, ensureGuestSession } = useAppContext();
  const theme = useTheme();
  const [suggestedCalories, setSuggestedCalories] = useState(0);
  const [isCalculating, setIsCalculating] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleGetStarted = async () => {
    if (!state.userProfile || isSaving) return;
    setSaveError(null);
    setIsSaving(true);
    try {
      const calculatedCalories = calculateDailyCalories(state.userProfile);
      const macroTargets = calculateMacroTargets(calculatedCalories);
      const today = toISODate();
      const dailyGoal = buildDailyGoal(calculatedCalories, today);

      // Make sure data has an owner (guest device profile or signed-in user)
      await ensureGuestSession();

      // Wait for both writes so the dashboard always opens with saved data.
      await setUserProfile({
        ...state.userProfile,
        dailyCalories: calculatedCalories,
        dailyProtein: macroTargets.protein,
        dailyCarbs: macroTargets.carbs,
        dailyFat: macroTargets.fat,
      });
      await setDailyGoal(dailyGoal);
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
      router.replace('/(tabs)/dashboard');
    } catch (error: any) {
      console.error('Error completing onboarding:', error);
      setSaveError(error?.message || 'Could not save your profile. Please try again.');
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (state.userProfile === null) {
      router.replace('/(onboarding)/welcome');
      return;
    }
    setSuggestedCalories(calculateDailyCalories(state.userProfile));
    setIsCalculating(false);
  }, [state.userProfile, router]);

  const themedStyles = useThemedStyles((t) => ({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: t.spacing[4] },
    card: { alignItems: 'center' as const, paddingVertical: t.spacing[4] },
    calories: { ...t.typography.numericLarge, color: t.colors.primary },
    sub: { ...t.typography.bodyMedium, color: t.colors.textSecondary, marginTop: t.spacing[2], textAlign: 'center' as const },
  }));

  if (state.userProfile === null) return null;

  if (isCalculating) {
    return (
      <View style={themedStyles.center}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={{ ...theme.typography.bodyMedium, color: theme.colors.textSecondary, marginTop: 12 }}>
          Calculating your needs…
        </Text>
      </View>
    );
  }

  return (
    <OnboardingShell step={6} title="You're all set!" onNext={handleGetStarted} nextLabel={isSaving ? 'Saving…' : 'Get Started'} nextDisabled={isSaving}>
      <Card variant="filled" padding="md" style={themedStyles.card}>
        <Text style={{ ...theme.typography.labelMedium, color: theme.colors.textSecondary, textTransform: 'uppercase' as const }}>
          Your suggested daily intake
        </Text>
        <Text style={themedStyles.calories}>{suggestedCalories} kcal</Text>
        <Text style={themedStyles.sub}>Based on your information. You can adjust it later in Profile.</Text>
      </Card>
      {saveError && (
        <View style={{ backgroundColor: theme.colors.errorLight, padding: 12, borderRadius: 12, marginTop: 12 }}>
          <Text style={{ color: theme.colors.error, ...theme.typography.bodyMedium }}>{saveError}</Text>
        </View>
      )}
    </OnboardingShell>
  );
}
