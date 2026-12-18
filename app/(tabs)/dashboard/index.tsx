import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Button } from '@/components/ui/Button';
import { CircularProgress } from '@/components/ui/ProgressBar';
import { MacroPill, ScreenHeader, EmptyState, StatCard } from '@/components/ui/Primitives';
import { BarChart } from '@/components/ui/Charts';
import { getTodayISO, formatDateLabel, getDailySummary } from '@/utils/nutrition';
import { confirmAction, notify } from '@/utils/confirm';

export default function DashboardScreen() {
  const router = useRouter();
  const {
    state,
    getMealsForDate,
    getTotalsForDate,
    getExercisesForDate,
    getExerciseCaloriesForDate,
    addExercise,
    removeExercise,
    calorieHistory,
  } = useAppContext();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const today = getTodayISO();
  const dayMeals = getMealsForDate(today);
  const consumed = getTotalsForDate(today);
  const todayExercises = getExercisesForDate(today);
  const exerciseCalories = getExerciseCaloriesForDate(today);
  const dailyGoal = state.dailyGoal || { calories: 2200, protein: 150, carbs: 250, fat: 70 };

  // Gross = food, Net = food - exercise, Remaining = goal - net.
  const summary = getDailySummary(state.meals, state.exercises, today, dailyGoal.calories);
  const net = summary.netCalories;
  const remaining = summary.remainingCalories;
  const overBudget = summary.overBudget;
  const progress = dailyGoal.calories > 0 ? Math.max(0, net) / dailyGoal.calories : 0;
  const dateString = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  const ringColor = progress < 0.8 ? theme.colors.primary : progress < 1 ? theme.colors.warning : theme.colors.error;

  // Exercise quick-add modal state
  const [showExercise, setShowExercise] = useState(false);
  const [exName, setExName] = useState('');
  const [exCalories, setExCalories] = useState('');
  const [exMinutes, setExMinutes] = useState('');
  const [exError, setExError] = useState<string | null>(null);
  const [exSaving, setExSaving] = useState(false);

  const history = calorieHistory(7);
  const chartData = useMemo(
    () =>
      history.map((d) => ({
        label: formatDateLabel(d.date).split(',')[0]?.slice(0, 3) || '–',
        value: Math.round(d.calories),
      })),
    [history]
  );

  const handleAddExercise = async () => {
    if (exSaving) return;
    const name = exName.trim();
    const cals = parseFloat(exCalories);
    const mins = exMinutes.trim() ? parseFloat(exMinutes) : undefined;
    if (!name) return setExError('Enter an activity name.');
    if (isNaN(cals) || cals <= 0 || cals > 5000) return setExError('Enter calories burned between 1 and 5000.');
    if (mins !== undefined && (isNaN(mins) || mins <= 0 || mins > 1440)) return setExError('Enter valid minutes.');
    setExError(null);
    setExSaving(true);
    try {
      await addExercise({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        caloriesBurned: Math.round(cals),
        durationMinutes: mins ? Math.round(mins) : undefined,
        date: today,
      });
      setExName('');
      setExCalories('');
      setExMinutes('');
      setShowExercise(false);
    } catch (e: any) {
      // Keep the form open with the typed values so the user can retry.
      setExError(e?.message || 'Could not save exercise. Please try again.');
    } finally {
      setExSaving(false);
    }
  };

  const handleDeleteExercise = (id: string, name: string) => {
    confirmAction({
      title: 'Remove exercise?',
      message: `Remove "${name}" from today?`,
      confirmText: 'Remove',
      destructive: true,
      onConfirm: () => {
        void removeExercise(id).catch((e: any) => notify('Could not remove', e?.message || 'Please try again.'));
      },
    });
  };

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: {
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingBottom: t.spacing[10],
      gap: t.spacing[5],
    },
    hero: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.xl,
      padding: t.spacing[5],
      ...t.shadows.sm,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    heroRing: { position: 'relative' as const, width: 132, height: 132, alignItems: 'center' as const, justifyContent: 'center' as const },
    heroCenter: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
    heroKcal: { fontSize: 32, fontWeight: '800' as const, letterSpacing: -1, color: t.colors.textPrimary },
    heroKcalUnit: { fontSize: 12, color: t.colors.textTertiary, marginTop: -2 },
    heroBody: { flex: 1, marginLeft: t.spacing[4] },
    heroLabel: { fontSize: 12, fontWeight: '700' as const, color: t.colors.textSecondary, textTransform: 'uppercase' as const, letterSpacing: 0.6 },
    heroRemaining: { fontSize: 28, fontWeight: '800' as const, color: ringColor, letterSpacing: -0.5, marginTop: 4 },
    heroRemainingUnit: { fontSize: 13, color: t.colors.textTertiary },
    heroHint: { fontSize: 12, color: t.colors.textSecondary, marginTop: 6, lineHeight: 17 },
    macroRow: { flexDirection: 'row' as const, gap: t.spacing[2] },
    quickRow: { flexDirection: 'row' as const, gap: t.spacing[2] },
    quickBtn: {
      flex: 1,
      minHeight: 60,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      paddingVertical: t.spacing[3],
      borderRadius: t.borderRadius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
      ...t.shadows.xs,
      gap: 6,
    },
    quickLabel: { fontSize: 12, fontWeight: '700' as const, color: t.colors.textSecondary },
    statsRow: { flexDirection: 'row' as const, gap: t.spacing[2] },
    sectionHead: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, marginBottom: 8 },
    sectionTitle: { fontSize: 18, fontWeight: '800' as const, color: t.colors.textPrimary },
    sectionLink: { fontSize: 13, fontWeight: '700' as const, color: t.colors.primary },
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.xl,
      padding: t.spacing[4],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    exRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: t.spacing[2],
      gap: t.spacing[3],
    },
    exIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: t.colors.successLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    exName: { fontSize: 14, fontWeight: '700' as const, color: t.colors.textPrimary },
    exMeta: { fontSize: 12, color: t.colors.textTertiary, marginTop: 2 },
    exKcal: { fontSize: 13, fontWeight: '800' as const, color: t.colors.success },
    recentRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingVertical: t.spacing[3],
      paddingHorizontal: t.spacing[3],
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.md,
      marginBottom: t.spacing[2],
      gap: t.spacing[3],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    recentIcon: {
      width: 40,
      height: 40,
      borderRadius: t.borderRadius.md,
      backgroundColor: t.colors.primaryLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    recentName: { fontSize: 15, fontWeight: '700' as const, color: t.colors.textPrimary },
    recentMeta: { fontSize: 12, color: t.colors.textTertiary, marginTop: 2 },
    recentKcal: { fontSize: 13, fontWeight: '800' as const, color: t.colors.textSecondary },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end' as const,
    },
    modalCard: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.borderRadius.xl,
      borderTopRightRadius: t.borderRadius.xl,
      padding: t.spacing[5],
      paddingBottom: t.spacing[8],
      gap: t.spacing[3],
    },
    modalTitle: { fontSize: 20, fontWeight: '800' as const, color: t.colors.textPrimary },
    modalLabel: { fontSize: 13, fontWeight: '600' as const, color: t.colors.textSecondary, marginBottom: 4 },
    modalInput: {
      borderWidth: 1,
      borderColor: t.colors.borderLight,
      borderRadius: t.borderRadius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      minHeight: 48,
      fontSize: 16,
      color: t.colors.textPrimary,
      backgroundColor: t.colors.surface,
    },
    modalError: { color: t.colors.error, fontSize: 13 },
    modalRow: { flexDirection: 'row' as const, gap: t.spacing[3] },
  }));

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']} testID="dashboard-screen">
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <ScreenHeader
          title="Today"
          subtitle={dateString}
          right={
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => router.push('/progress')}
                hitSlop={12}
                accessibilityLabel="Open progress charts"
                style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}
              >
                <MaterialCommunityIcons name="chart-line" size={22} color={theme.colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/profile')}
                hitSlop={12}
                accessibilityLabel="Open profile and settings"
                style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}
              >
                <MaterialCommunityIcons name="account" size={22} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>
          }
        />

        {/* Hero: calorie ring + remaining (based on net calories) */}
        <View style={s.hero}>
          <View style={s.heroRing}>
            <CircularProgress progress={Math.min(progress, 1)} size={132} strokeWidth={14} progressColor={ringColor} trackColor={theme.colors.borderLight} />
            <View style={s.heroCenter}>
              <Text style={s.heroKcal}>{Math.round(net)}</Text>
              <Text style={s.heroKcalUnit}>net kcal</Text>
            </View>
          </View>
          <View style={s.heroBody}>
            <Text style={s.heroLabel}>{overBudget ? 'Over budget' : 'Remaining'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text style={s.heroRemaining}>{Math.abs(Math.round(remaining))}</Text>
              <Text style={s.heroRemainingUnit}> kcal</Text>
            </View>
            <Text style={s.heroHint}>
              {`Food ${Math.round(consumed.calories)} − Exercise ${Math.round(exerciseCalories)} = ${Math.round(net)} kcal\nGoal ${dailyGoal.calories} kcal`}
            </Text>
          </View>
        </View>

        {/* Macro breakdown (from food intake) */}
        <View style={s.macroRow}>
          <MacroPill
            label="Protein"
            value={consumed.protein.toFixed(1)}
            unit={`/${dailyGoal.protein}g`}
            color={theme.colors.protein}
            progress={dailyGoal.protein > 0 ? consumed.protein / dailyGoal.protein : 0}
          />
          <MacroPill
            label="Carbs"
            value={consumed.carbs.toFixed(1)}
            unit={`/${dailyGoal.carbs}g`}
            color={theme.colors.carbs}
            progress={dailyGoal.carbs > 0 ? consumed.carbs / dailyGoal.carbs : 0}
          />
          <MacroPill
            label="Fat"
            value={consumed.fat.toFixed(1)}
            unit={`/${dailyGoal.fat}g`}
            color={theme.colors.fat}
            progress={dailyGoal.fat > 0 ? consumed.fat / dailyGoal.fat : 0}
          />
        </View>

        {/* Quick actions */}
        <View style={s.quickRow}>
          <TouchableOpacity style={s.quickBtn} onPress={() => router.push('/add-food/camera')} accessibilityLabel="Scan food with camera">
            <MaterialCommunityIcons name="camera" size={24} color={theme.colors.primary} />
            <Text style={s.quickLabel}>Scan</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.quickBtn} onPress={() => router.push('/add-food/search-food')} accessibilityLabel="Search food database">
            <MaterialCommunityIcons name="magnify" size={24} color={theme.colors.success} />
            <Text style={s.quickLabel}>Search</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.quickBtn} onPress={() => router.push('/add-food/manual-entry')} accessibilityLabel="Add food manually">
            <MaterialCommunityIcons name="pencil" size={24} color={theme.colors.warning} />
            <Text style={s.quickLabel}>Manual</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.quickBtn} onPress={() => setShowExercise(true)} accessibilityLabel="Log exercise">
            <MaterialCommunityIcons name="run" size={24} color={theme.colors.dinner} />
            <Text style={s.quickLabel}>Exercise</Text>
          </TouchableOpacity>
        </View>

        {/* Intake / exercise / net */}
        <View style={s.statsRow}>
          <StatCard label="Food" value={Math.round(consumed.calories)} unit="kcal" />
          <StatCard label="Exercise" value={Math.round(exerciseCalories)} unit="kcal" accentColor={theme.colors.success} />
          <StatCard label="Net" value={Math.round(net)} unit="kcal" accentColor={theme.colors.primary} />
        </View>

        {/* Exercise log */}
        {todayExercises.length > 0 && (
          <View style={s.card}>
            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Exercise today</Text>
              <TouchableOpacity
                onPress={() => setShowExercise(true)}
                style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Add exercise"
              >
                <Text style={s.sectionLink}>Add</Text>
              </TouchableOpacity>
            </View>
            {todayExercises.map((ex) => (
              <View key={ex.id} style={s.exRow}>
                <View style={s.exIcon}>
                  <MaterialCommunityIcons name="run" size={18} color={theme.colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.exName}>{ex.name}</Text>
                  <Text style={s.exMeta}>{ex.durationMinutes ? `${ex.durationMinutes} min · ` : ''}log</Text>
                </View>
                <Text style={s.exKcal}>-{Math.round(ex.caloriesBurned)} kcal</Text>
                <TouchableOpacity
                  onPress={() => handleDeleteExercise(ex.id, ex.name)}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${ex.name}`}
                >
                  <MaterialCommunityIcons name="close-circle-outline" size={20} color={theme.colors.textTertiary} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* 7-day calorie chart */}
        <View>
          <View style={s.sectionHead}>
            <Text style={s.sectionTitle}>Last 7 days</Text>
            <TouchableOpacity
              onPress={() => router.push('/progress')}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
              accessibilityRole="button"
              accessibilityLabel="Open weekly progress details"
            >
              <Text style={s.sectionLink}>Details</Text>
            </TouchableOpacity>
          </View>
          {chartData.some((d) => d.value > 0) ? (
            <BarChart data={chartData} goal={dailyGoal.calories} height={150} testID="dashboard-calorie-chart" />
          ) : (
            <View style={s.card}>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
                Log meals to see your weekly calories.
              </Text>
            </View>
          )}
        </View>

        {/* Recent meals */}
        <View>
          <View style={s.sectionHead}>
            <Text style={s.sectionTitle}>Today's Meals</Text>
            <TouchableOpacity
              onPress={() => router.push('/diary')}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
              accessibilityRole="button"
              accessibilityLabel="Open food diary"
            >
              <Text style={s.sectionLink}>See diary</Text>
            </TouchableOpacity>
          </View>
          {dayMeals.length > 0 ? (
            dayMeals.slice(-4).reverse().map((meal) => (
              <TouchableOpacity key={meal.id} style={s.recentRow} onPress={() => router.push('/diary')}>
                <View style={s.recentIcon}>
                  <MaterialCommunityIcons name="food" size={20} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.recentName}>{meal.foodName}</Text>
                  <Text style={s.recentMeta}>{meal.serving}</Text>
                </View>
                <Text style={s.recentKcal}>{Math.round(meal.calories)} kcal</Text>
              </TouchableOpacity>
            ))
          ) : (
            <EmptyState
              icon="bowl-outline"
              title="Nothing logged yet"
              message="Snap a meal or add one manually to start tracking."
              action={
                <Button
                  variant="primary"
                  leftIcon={<MaterialCommunityIcons name="camera" size={20} color={theme.colors.textOnPrimary} />}
                  onPress={() => router.push('/add-food/camera')}
                >
                  Scan Food
                </Button>
              }
            />
          )}
        </View>
      </ScrollView>

      {/* Exercise modal */}
      <Modal visible={showExercise} transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={() => { if (!exSaving) setShowExercise(false); }}>
        <KeyboardAvoidingView style={s.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <View style={[s.modalCard, { paddingBottom: 24 + insets.bottom }]}>
            <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
              Exercise calories are kept separate from food intake and subtracted from your net calories.
            </Text>
            <View>
              <Text style={s.modalLabel}>Activity</Text>
              <TextInput
                style={s.modalInput}
                placeholder="e.g. Walking, Running, Cycling"
                placeholderTextColor={theme.colors.textTertiary}
                value={exName}
                onChangeText={setExName}
              />
            </View>
            <View style={s.modalRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalLabel}>Calories burned</Text>
                <TextInput
                  style={s.modalInput}
                  placeholder="e.g. 250"
                  placeholderTextColor={theme.colors.textTertiary}
                  keyboardType="number-pad"
                  value={exCalories}
                  onChangeText={setExCalories}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.modalLabel}>Minutes (optional)</Text>
                <TextInput
                  style={s.modalInput}
                  placeholder="e.g. 30"
                  placeholderTextColor={theme.colors.textTertiary}
                  keyboardType="number-pad"
                  value={exMinutes}
                  onChangeText={setExMinutes}
                />
              </View>
            </View>
            {exError && <Text style={s.modalError}>{exError}</Text>}
            <View style={s.modalRow}>
              <Button
                variant="outline"
                style={{ flex: 1 }}
                onPress={() => setShowExercise(false)}
                disabled={exSaving}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                style={{ flex: 1 }}
                onPress={handleAddExercise}
                loading={exSaving}
                disabled={exSaving}
              >
                Add Exercise
              </Button>
            </View>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
