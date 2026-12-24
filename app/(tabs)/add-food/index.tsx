import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { ScreenHeader, OptionCard, SegmentedControl } from '@/components/ui/Primitives';
import { MealEntry, MealType } from '@/models';
import { getTodayISO } from '@/utils/nutrition';
import { FOOD_DATABASE } from '@/data/foods';
import { confirmAction } from '@/utils/confirm';

const MEAL_OPTIONS: { label: string; value: MealType }[] = [
  { label: 'Breakfast', value: MealType.BREAKFAST },
  { label: 'Lunch', value: MealType.LUNCH },
  { label: 'Dinner', value: MealType.DINNER },
  { label: 'Snack', value: MealType.SNACK },
];

function defaultMealForNow(): MealType {
  const h = new Date().getHours();
  if (h < 11) return MealType.BREAKFAST;
  if (h < 16) return MealType.LUNCH;
  if (h < 21) return MealType.DINNER;
  return MealType.SNACK;
}

function isValidMealType(v: unknown): v is MealType {
  return typeof v === 'string' && (Object.values(MealType) as string[]).includes(v);
}

export default function AddFoodScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { state, addMeal, toggleFavorite } = useAppContext();
  const params = useLocalSearchParams<{ mealType?: string }>();
  const [mealType, setMealType] = useState<MealType>(
    isValidMealType(params.mealType) ? params.mealType : defaultMealForNow()
  );

  // The tab stays mounted, so update the selection when the diary sends a new
  // meal type (for example Dinner -> Add).
  useEffect(() => {
    if (isValidMealType(params.mealType)) setMealType(params.mealType);
  }, [params.mealType]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const out: MealEntry[] = [];
    for (let i = state.meals.length - 1; i >= 0 && out.length < 6; i--) {
      const m = state.meals[i];
      const key = m.foodName.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(m);
      }
    }
    return out;
  }, [state.meals]);

  const favoriteEntries = useMemo(
    () =>
      state.favorites
        .map((name) => FOOD_DATABASE.find((f) => f.name === name))
        .filter((f): f is (typeof FOOD_DATABASE)[number] => !!f),
    [state.favorites]
  );

  const logFromTemplate = async (
    key: string,
    item: { foodName: string; serving: string; calories: number; protein: number; carbs: number; fat: number; source: MealEntry['source']; notes?: string }
  ) => {
    if (savingKey) return; // block double taps
    setSavingKey(key);
    setError(null);
    setMessage(null);
    try {
      await addMeal({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        foodName: item.foodName,
        serving: item.serving,
        calories: item.calories,
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat,
        mealType,
        date: getTodayISO(),
        source: item.source ?? 'search',
        ...(item.notes?.trim() ? { notes: item.notes.trim() } : {}),
      });
      setMessage(`${item.foodName} added to ${mealType}.`);
    } catch (e: any) {
      setError(e?.message || 'Could not save that food. Please try again.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleRemoveFavorite = (name: string) => {
    confirmAction({
      title: 'Remove favorite?',
      message: `Remove "${name}" from favorites?`,
      confirmText: 'Remove',
      destructive: true,
      onConfirm: () => {
        void toggleFavorite(name).catch((e: any) => setError(e?.message || 'Could not update favorites.'));
      },
    });
  };

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: { paddingHorizontal: t.layout.screenPaddingHorizontal, paddingBottom: t.spacing[10], gap: t.spacing[4] },
    sectionTitle: { fontSize: 16, fontWeight: '800' as const, color: t.colors.textPrimary, marginBottom: 8 },
    row: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
      padding: t.spacing[3],
      marginBottom: t.spacing[2],
      gap: t.spacing[3],
      ...t.shadows.xs,
    },
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: t.borderRadius.md,
      backgroundColor: t.colors.primaryLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    name: { fontSize: 15, fontWeight: '700' as const, color: t.colors.textPrimary },
    meta: { fontSize: 12, color: t.colors.textTertiary, marginTop: 2 },
    kcal: { fontSize: 13, fontWeight: '800' as const, color: t.colors.textSecondary },
    rowPressed: { opacity: 0.6 },
    success: {
      backgroundColor: t.colors.successLight,
      padding: t.spacing[3],
      borderRadius: t.borderRadius.md,
    },
    successText: { color: t.colors.success, fontSize: 13, fontWeight: '700' as const },
    error: {
      backgroundColor: t.colors.errorLight,
      padding: t.spacing[3],
      borderRadius: t.borderRadius.md,
    },
    errorText: { color: t.colors.error, fontSize: 13, fontWeight: '600' as const },
    hint: { fontSize: 13, color: t.colors.textTertiary, textAlign: 'center' as const, paddingVertical: t.spacing[2] },
  }));

  const go = (route: string) => router.push(`${route}?mealType=${mealType}` as any);

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']} testID="add-food-screen">
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Add Food" subtitle="Snap, search, or type your meal" />

        <View>
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary, marginBottom: 6, textTransform: 'uppercase' }}>
            Add to
          </Text>
          <SegmentedControl options={MEAL_OPTIONS} value={mealType} onChange={setMealType} />
        </View>

        {message && (
          <View style={s.success}>
            <Text style={s.successText}>{message}</Text>
          </View>
        )}
        {error && (
          <View style={s.error}>
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        <View style={{ gap: 10 }}>
          <OptionCard
            icon="camera"
            title="Scan Food"
            subtitle="Take a photo and estimate nutrition"
            accentColor={theme.colors.primary}
            onPress={() => go('/add-food/camera')}
            testID="add-food-camera"
          />
          <OptionCard
            icon="image"
            title="Choose from Gallery"
            subtitle="Pick a meal photo from your library"
            accentColor={theme.colors.primaryDark}
            onPress={() => router.push(`/add-food/camera?pick=gallery&mealType=${mealType}` as any)}
            testID="add-food-gallery"
          />
          <OptionCard
            icon="magnify"
            title="Search Food"
            subtitle="Autocomplete from the food database"
            accentColor={theme.colors.success}
            onPress={() => go('/add-food/search-food')}
            testID="add-food-search"
          />
          <OptionCard
            icon="pencil"
            title="Custom Food Entry"
            subtitle="Enter your own name, calories and macros"
            accentColor={theme.colors.warning}
            onPress={() => go('/add-food/manual-entry')}
            testID="add-food-manual"
          />
        </View>

        {/* Recent foods */}
        <View>
          <Text style={s.sectionTitle}>Recent Foods</Text>
          {recentFoods.length === 0 ? (
            <Text style={s.hint}>Foods you log will appear here for quick re-adding.</Text>
          ) : (
            recentFoods.map((item) => (
              <TouchableOpacity
                key={item.foodName}
                style={[s.row, savingKey === `recent:${item.foodName}` && s.rowPressed]}
                disabled={!!savingKey}
                onPress={() =>
                  logFromTemplate(`recent:${item.foodName}`, {
                    foodName: item.foodName,
                    serving: item.serving,
                    calories: item.calories,
                    protein: item.protein,
                    carbs: item.carbs,
                    fat: item.fat,
                    source: item.source ?? 'search',
                    notes: item.notes,
                  })
                }
                accessibilityLabel={`Add ${item.foodName} again`}
              >
                <View style={s.iconWrap}>
                  <MaterialCommunityIcons name="history" size={20} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={1}>{item.foodName}</Text>
                  <Text style={s.meta} numberOfLines={1}>{item.serving} · {savingKey === `recent:${item.foodName}` ? 'Saving…' : 'tap to add again'}</Text>
                </View>
                <Text style={s.kcal}>{Math.round(item.calories)} kcal</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Favorites */}
        <View>
          <Text style={s.sectionTitle}>Favorites</Text>
          {favoriteEntries.length === 0 ? (
            <Text style={s.hint}>Tap the star on a search result to save it here.</Text>
          ) : (
            favoriteEntries.map((f) => (
              <View key={f.name} style={s.row}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12, opacity: savingKey === `fav:${f.name}` ? 0.6 : 1 }}
                  disabled={!!savingKey}
                  onPress={() =>
                    logFromTemplate(`fav:${f.name}`, {
                      foodName: f.name,
                      serving: f.serving,
                      calories: f.calories,
                      protein: f.protein,
                      carbs: f.carbs,
                      fat: f.fat,
                      source: 'search',
                    })
                  }
                  accessibilityLabel={`Add ${f.name} from favorites`}
                >
                  <View style={s.iconWrap}>
                    <MaterialCommunityIcons name="star" size={20} color={theme.colors.warning} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{f.name}</Text>
                    <Text style={s.meta}>{f.serving}</Text>
                  </View>
                  <Text style={s.kcal}>{f.calories} kcal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleRemoveFavorite(f.name)}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${f.name} from favorites`}
                >
                  <MaterialCommunityIcons name="star-off-outline" size={20} color={theme.colors.textTertiary} />
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
