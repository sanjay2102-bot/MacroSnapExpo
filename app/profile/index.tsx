import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Picker } from '@react-native-picker/picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useTheme, useThemedStyles } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Divider } from '@/components/ui/Divider';
import { ActivityLevel, GoalType } from '@/models';
import { calculateDailyCalories, calculateMacroTargets, getTodayISO } from '@/utils/nutrition';
import { confirmAction, notify } from '@/utils/confirm';

const ACTIVITY_OPTIONS: { label: string; value: ActivityLevel }[] = [
  { label: 'Sedentary', value: ActivityLevel.SEDENTARY },
  { label: 'Lightly Active', value: ActivityLevel.LIGHT },
  { label: 'Moderately Active', value: ActivityLevel.MODERATE },
  { label: 'Very Active', value: ActivityLevel.ACTIVE },
  { label: 'Extra Active', value: ActivityLevel.VERY_ACTIVE },
];

const GOAL_OPTIONS: { label: string; value: GoalType }[] = [
  { label: 'Maintain Weight', value: GoalType.MAINTAIN },
  { label: 'Lose Weight', value: GoalType.LOSE },
  { label: 'Gain Weight', value: GoalType.GAIN },
];

export default function ProfileScreen() {
  const {
    state,
    setUserProfile,
    setDailyGoal,
    addWeight,
    logout,
    deleteAccount,
    updateDisplayName,
    changePassword,
  } = useAppContext();
  const themeCtx = useTheme();
  const router = useRouter();
  const user = state.currentUser;

  const [age, setAge] = useState<string>((state.userProfile?.age ?? '').toString());
  const [sex, setSex] = useState<'male' | 'female' | 'other'>(state.userProfile?.sex || 'male');
  const [height, setHeight] = useState<string>((state.userProfile?.height ?? '').toString());
  const [weight, setWeight] = useState<string>((state.userProfile?.weight ?? '').toString());
  const [targetWeight, setTargetWeight] = useState<string>((state.userProfile?.targetWeight ?? '').toString());
  const [activity, setActivity] = useState<ActivityLevel>(state.userProfile?.activityLevel || ActivityLevel.MODERATE);
  const [goal, setGoal] = useState<GoalType>(state.userProfile?.goal || GoalType.MAINTAIN);
  const [logWeight, setLogWeight] = useState<string>((state.userProfile?.weight ?? '').toString());
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [weightSaving, setWeightSaving] = useState(false);

  // Account fields
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountMessage, setAccountMessage] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  useEffect(() => {
    setAge((state.userProfile?.age ?? '').toString());
    setSex(state.userProfile?.sex || 'male');
    setHeight((state.userProfile?.height ?? '').toString());
    setWeight((state.userProfile?.weight ?? '').toString());
    setTargetWeight((state.userProfile?.targetWeight ?? '').toString());
    setActivity(state.userProfile?.activityLevel || ActivityLevel.MODERATE);
    setGoal(state.userProfile?.goal || GoalType.MAINTAIN);
    setLogWeight((state.userProfile?.weight ?? '').toString());
  }, [state.userProfile]);

  useEffect(() => {
    setDisplayName(user?.name || '');
  }, [user?.name]);

  const themedStyles = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: t.spacing[2],
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingVertical: t.spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: t.colors.borderLight,
    },
    title: { ...t.typography.headlineSmall, color: t.colors.textPrimary, flex: 1 },
    content: { padding: t.layout.screenPaddingHorizontal, gap: t.spacing[4], paddingBottom: t.spacing[10] },
    sectionTitle: { ...t.typography.titleMedium, color: t.colors.textPrimary, marginBottom: t.spacing[1] },
    muted: { ...t.typography.bodySmall, color: t.colors.textSecondary },
    pickerWrap: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
      borderRadius: t.borderRadius.md,
      overflow: 'hidden' as const,
      marginTop: t.spacing[2],
    },
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing[3] },
    preview: { alignItems: 'center' as const, paddingVertical: t.spacing[2] },
    previewValue: { ...t.typography.numericLarge, color: t.colors.primary },
    previewLabel: { ...t.typography.bodySmall, color: t.colors.textSecondary, marginTop: 2 },
    successBox: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md, gap: t.spacing[2] },
    successText: { color: t.colors.success, ...t.typography.bodyMedium },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, ...t.typography.bodyMedium },
  }));

  const estimatedCalories = (() => {
    const profile = {
      age: parseInt(age, 10),
      sex,
      height: parseFloat(height),
      weight: parseFloat(weight),
      activityLevel: activity,
      goal,
    };
    if ([profile.age, profile.height, profile.weight].some((n) => isNaN(n))) return null;
    return calculateDailyCalories(profile);
  })();

  const macros = estimatedCalories ? calculateMacroTargets(estimatedCalories) : null;

  const handleSaveProfile = async () => {
    if (profileSaving) return;
    const a = parseInt(age, 10);
    const h = parseFloat(height);
    const w = parseFloat(weight);
    if (isNaN(a) || a < 1 || a > 120) {
      setError('Enter an age between 1 and 120.');
      setSaved(null);
      return;
    }
    if (isNaN(h) || h < 50 || h > 300) {
      setError('Enter a height between 50 and 300 cm.');
      setSaved(null);
      return;
    }
    if (isNaN(w) || w < 20 || w > 500) {
      setError('Enter a weight between 20 and 500 kg.');
      setSaved(null);
      return;
    }
    setError(null);
    setSaved(null);
    setProfileSaving(true);
    const today = getTodayISO();
    try {
      const tw = parseFloat(targetWeight);
      // Wait for storage confirmation before showing "Profile saved."
      await setUserProfile({
        ...state.userProfile,
        age: a,
        sex,
        height: h,
        weight: w,
        targetWeight: isNaN(tw) || tw <= 0 ? undefined : tw,
        activityLevel: activity,
        goal,
        dailyCalories: estimatedCalories ?? state.userProfile?.dailyCalories,
        dailyProtein: macros?.protein,
        dailyCarbs: macros?.carbs,
        dailyFat: macros?.fat,
      });
      if (estimatedCalories && macros) {
        await setDailyGoal({
          id: today,
          calories: estimatedCalories,
          protein: macros.protein,
          carbs: macros.carbs,
          fat: macros.fat,
          date: today,
        });
      }
      setSaved('Profile saved.');
    } catch (e: any) {
      setError(e?.message || 'Could not save your profile. Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogWeight = async () => {
    if (weightSaving) return;
    const w = parseFloat(logWeight);
    if (isNaN(w) || w < 20 || w > 500) {
      setError('Enter a weight between 20 and 500 kg.');
      return;
    }
    setError(null);
    setSaved(null);
    setWeightSaving(true);
    const today = getTodayISO();
    try {
      await addWeight({ id: `${today}-${Math.random().toString(36).slice(2, 6)}`, weight: w, date: today });
      setSaved('Weight logged for today.');
      setLogWeight(w.toString());
    } catch (e: any) {
      setError(e?.message || 'Could not save your weight. Please try again.');
    } finally {
      setWeightSaving(false);
    }
  };

  const handleSaveName = async () => {
    if (accountBusy) return;
    setAccountError(null);
    setAccountMessage(null);
    setAccountBusy(true);
    try {
      await updateDisplayName(displayName);
      setAccountMessage('Name updated.');
    } catch (e: any) {
      setAccountError(e?.message || 'Could not update name.');
    } finally {
      setAccountBusy(false);
    }
  };

  const handleChangePassword = async () => {
    if (accountBusy) return;
    setAccountError(null);
    setAccountMessage(null);
    if (newPassword.length < 6) {
      setAccountError('New password must be at least 6 characters.');
      return;
    }
    setAccountBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setAccountMessage('Password updated.');
    } catch (e: any) {
      setAccountError(e?.message || 'Could not update password.');
    } finally {
      setAccountBusy(false);
    }
  };

  const handleSignOut = () => {
    confirmAction({
      title: 'Sign out?',
      message: 'Your diary stays on this device and will be here when you sign back in.',
      confirmText: 'Sign Out',
      onConfirm: async () => {
        await logout();
        router.replace('/(auth)/sign-in');
      },
    });
  };

  const handleDeleteAccount = () => {
    confirmAction({
      title: 'Delete account?',
      message:
        'This permanently deletes your account and all local profile, diary and weight data. This cannot be undone.',
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteAccount();
          router.replace('/(onboarding)/welcome');
        } catch (e: any) {
          notify('Delete failed', e?.message || 'Could not delete account. Try again.');
        }
      },
    });
  };

  return (
    <SafeAreaView style={themedStyles.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={themedStyles.header}>
        <Button variant="ghost" size="sm" onPress={() => router.back()} leftIcon={<Text>‹</Text>}>
          Back
        </Button>
        <Text style={themedStyles.title}>Profile & Settings</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={themedStyles.content} keyboardShouldPersistTaps="handled">
          {/* Account */}
          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Account</Text>
            <Text style={themedStyles.muted}>
              {user?.isGuest || !user
                ? 'Using a local device profile. Sign in to protect your progress with an account.'
                : `Signed in as ${user.email}`}
            </Text>

            {(user?.isGuest || !user) && (
              <View style={{ gap: 8, marginTop: 12 }}>
                <Button variant="primary" onPress={() => router.push('/(auth)/sign-in')} fullWidth>
                  Sign In
                </Button>
                <Button variant="secondary" onPress={() => router.push('/(auth)/register')} fullWidth>
                  Create Account
                </Button>
              </View>
            )}

            {!user?.isGuest && user && (
              <>
                <Input
                  label="Display name"
                  value={displayName}
                  onChangeText={setDisplayName}
                  variant="outlined"
                  style={{ marginTop: 12 }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onPress={handleSaveName}
                  loading={accountBusy}
                  style={{ marginTop: 8, alignSelf: 'flex-start' }}
                >
                  Save Name
                </Button>

                <Divider style={{ marginVertical: 14 }} />
                <Text style={themedStyles.sectionTitle}>Change Password</Text>
                <Input
                  label="Current password"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                  variant="outlined"
                  style={{ marginTop: 8 }}
                />
                <Input
                  label="New password (min 6 characters)"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  variant="outlined"
                  style={{ marginTop: 8 }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onPress={handleChangePassword}
                  loading={accountBusy}
                  style={{ marginTop: 8, alignSelf: 'flex-start' }}
                >
                  Update Password
                </Button>
              </>
            )}

            {accountError && (
              <View style={[themedStyles.errorBox, { marginTop: 10 }]}>
                <Text style={themedStyles.errorText}>{accountError}</Text>
              </View>
            )}
            {accountMessage && (
              <View style={[themedStyles.successBox, { marginTop: 10 }]}>
                <Text style={themedStyles.successText}>{accountMessage}</Text>
              </View>
            )}
          </Card>

          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Personal Information</Text>
            <Input label="Age" keyboardType="number-pad" value={age} onChangeText={setAge} variant="outlined" style={{ marginTop: 12 }} />
            <Text style={{ ...themeCtx.theme.typography.bodyMedium, color: themeCtx.theme.colors.textPrimary, marginTop: 12 }}>Sex</Text>
            <View style={themedStyles.pickerWrap}>
              <Picker selectedValue={sex} onValueChange={(v) => setSex(v as any)} dropdownIconColor={themeCtx.theme.colors.textSecondary} style={{ color: themeCtx.theme.colors.textPrimary }}>
                <Picker.Item label="Male" value="male" />
                <Picker.Item label="Female" value="female" />
                <Picker.Item label="Other" value="other" />
              </Picker>
            </View>
            <Input label="Height (cm)" keyboardType="numeric" value={height} onChangeText={setHeight} variant="outlined" style={{ marginTop: 12 }} />
            <Input label="Current Weight (kg)" keyboardType="numeric" value={weight} onChangeText={setWeight} variant="outlined" style={{ marginTop: 12 }} />
            <Input label="Target Weight (kg)" keyboardType="numeric" value={targetWeight} onChangeText={setTargetWeight} variant="outlined" style={{ marginTop: 12 }} />
          </Card>

          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Activity & Goal</Text>
            <Text style={{ ...themeCtx.theme.typography.bodyMedium, color: themeCtx.theme.colors.textPrimary, marginTop: 4 }}>Activity level</Text>
            <View style={themedStyles.pickerWrap}>
              <Picker selectedValue={activity} onValueChange={(v) => setActivity(v as ActivityLevel)} dropdownIconColor={themeCtx.theme.colors.textSecondary} style={{ color: themeCtx.theme.colors.textPrimary }}>
                {ACTIVITY_OPTIONS.map((o) => <Picker.Item key={o.value} label={o.label} value={o.value} />)}
              </Picker>
            </View>
            <Text style={{ ...themeCtx.theme.typography.bodyMedium, color: themeCtx.theme.colors.textPrimary, marginTop: 12 }}>Goal</Text>
            <View style={themedStyles.pickerWrap}>
              <Picker selectedValue={goal} onValueChange={(v) => setGoal(v as GoalType)} dropdownIconColor={themeCtx.theme.colors.textSecondary} style={{ color: themeCtx.theme.colors.textPrimary }}>
                {GOAL_OPTIONS.map((o) => <Picker.Item key={o.value} label={o.label} value={o.value} />)}
              </Picker>
            </View>
          </Card>

          {estimatedCalories && (
            <Card variant="filled" padding="md">
              <View style={themedStyles.preview}>
                <Text style={themedStyles.previewValue}>{estimatedCalories} kcal</Text>
                <Text style={themedStyles.previewLabel}>
                  {macros ? `${macros.protein}g protein · ${macros.carbs}g carbs · ${macros.fat}g fat` : 'per day'}
                </Text>
              </View>
            </Card>
          )}

          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Log Weight</Text>
            <Input label="Today's weight (kg)" keyboardType="numeric" value={logWeight} onChangeText={setLogWeight} variant="outlined" style={{ marginTop: 12 }} />
            <Button
              variant="secondary"
              onPress={handleLogWeight}
              loading={weightSaving}
              disabled={weightSaving}
              fullWidth
              style={{ marginTop: 12 }}
            >
              Log Weight for Today
            </Button>
          </Card>

          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Appearance</Text>
            <View style={themedStyles.row}>
              <Text style={{ ...themeCtx.theme.typography.bodyMedium, color: themeCtx.theme.colors.textPrimary }}>Dark mode</Text>
              <Switch
                value={themeCtx.isDark}
                onValueChange={() => themeCtx.toggleMode()}
                trackColor={{ false: themeCtx.theme.colors.borderMedium, true: themeCtx.theme.colors.primary }}
              />
            </View>
          </Card>

          {error && (
            <View style={themedStyles.errorBox}>
              <Text style={themedStyles.errorText}>{error}</Text>
            </View>
          )}
          {saved && (
            <View style={themedStyles.successBox}>
              <Text style={themedStyles.successText}>{saved}</Text>
            </View>
          )}

          <Button
            variant="primary"
            onPress={handleSaveProfile}
            loading={profileSaving}
            disabled={profileSaving}
            fullWidth
          >
            Save Profile
          </Button>

          <Card variant="outlined" padding="md">
            <Text style={themedStyles.sectionTitle}>Shortcuts</Text>
            <Button variant="ghost" onPress={() => router.push('/diary')} fullWidth leftIcon={<MaterialCommunityIcons name="book-open-variant" size={18} color={themeCtx.theme.colors.primary} />} style={{ justifyContent: 'flex-start' }}>
              Food Diary
            </Button>
            <Button variant="ghost" onPress={() => router.push('/progress')} fullWidth leftIcon={<MaterialCommunityIcons name="chart-line" size={18} color={themeCtx.theme.colors.primary} />} style={{ justifyContent: 'flex-start' }}>
              Progress
            </Button>
          </Card>

          <Divider style={{ marginVertical: 4 }} />

          {!user?.isGuest && user && (
            <Button variant="destructive" onPress={handleSignOut} fullWidth>
              Sign Out
            </Button>
          )}
          <Button variant="outline" onPress={handleDeleteAccount} fullWidth>
            {user?.isGuest ? 'Delete Local Profile & Data' : 'Delete Account'}
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
