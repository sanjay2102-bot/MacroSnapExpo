import { View, Text, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMemo, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/Primitives';
import { MealEntry, MealType } from '@/models';
import { searchFoods, type FoodDBEntry } from '@/data/foods';
import { getTodayISO } from '@/utils/nutrition';

const MEAL_OPTIONS: { label: string; value: MealType }[] = [
  { label: 'Breakfast', value: MealType.BREAKFAST },
  { label: 'Lunch', value: MealType.LUNCH },
  { label: 'Dinner', value: MealType.DINNER },
  { label: 'Snack', value: MealType.SNACK },
];

function referenceGrams(serving: string): number {
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i);
  return m ? parseFloat(m[1]) : 100;
}

function isValidMealType(v: unknown): v is MealType {
  return typeof v === 'string' && (Object.values(MealType) as string[]).includes(v);
}

export default function SearchFoodScreen() {
  const { addMeal, state, toggleFavorite } = useAppContext();
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ mealType?: string }>();
  const [query, setQuery] = useState('');
  const [mealType, setMealType] = useState<MealType>(isValidMealType(params.mealType) ? params.mealType : MealType.LUNCH);
  const [grams, setGrams] = useState('100');
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const results = useMemo(() => (query.trim() ? searchFoods(query).slice(0, 30) : []), [query]);

  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const out: MealEntry[] = [];
    for (let i = state.meals.length - 1; i >= 0 && out.length < 5; i--) {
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
        .map((name) => searchFoods(name).find((f) => f.name === name))
        .filter((f): f is FoodDBEntry => !!f),
    [state.favorites]
  );

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingVertical: t.spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: t.colors.borderLight,
      gap: t.spacing[2],
    },
    title: { ...t.typography.headlineSmall, color: t.colors.textPrimary, flex: 1 },
    content: { padding: t.layout.screenPaddingHorizontal, gap: t.spacing[3], paddingBottom: t.spacing[10] },
    sectionLabel: { fontSize: 12, fontWeight: '700' as const, color: t.colors.textSecondary, textTransform: 'uppercase' as const, letterSpacing: 0.5, marginTop: t.spacing[2] },
    foodName: { ...t.typography.titleMedium, color: t.colors.textPrimary },
    macroLine: { ...t.typography.bodySmall, color: t.colors.textSecondary, marginTop: 2 },
    cals: { ...t.typography.numericSmall, color: t.colors.primary },
    row: { flexDirection: 'row' as const, alignItems: 'center', gap: t.spacing[2] },
    emptyText: { ...t.typography.bodyMedium, color: t.colors.textSecondary, textAlign: 'center' as const, paddingVertical: t.spacing[4] },
    success: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    successText: { color: t.colors.success, fontSize: 13, fontWeight: '700' as const },
    error: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, fontSize: 13, fontWeight: '600' as const },
    gramsInput: { width: 112 },
    starButton: {
      width: 44,
      height: 44,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderRadius: 22,
    },
    recentRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: t.spacing[3],
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
      padding: t.spacing[3],
      marginBottom: t.spacing[2],
      minHeight: 48,
    },
  }));

  const parsedGrams = Math.max(1, Math.min(5000, Math.round(parseFloat(grams) || 100)));
  const gramsValid = /^\d+(\.\d+)?$/.test(grams.trim()) && parseFloat(grams) >= 1 && parseFloat(grams) <= 5000;

  const scaled = (food: FoodDBEntry) => {
    const ref = referenceGrams(food.serving);
    const scale = parsedGrams / ref;
    return {
      calories: Math.round(food.calories * scale),
      protein: Math.round(food.protein * scale * 10) / 10,
      carbs: Math.round(food.carbs * scale * 10) / 10,
      fat: Math.round(food.fat * scale * 10) / 10,
    };
  };

  const handleAddFood = async (food: FoodDBEntry) => {
    if (savingKey) return; // block double taps
    if (!gramsValid) {
      setError('Enter a quantity between 1 and 5000 grams.');
      setAdded(null);
      return;
    }
    const key = `db:${food.name}`;
    const macros = scaled(food);
    const mealEntry: MealEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      foodName: food.name,
      serving: `${parsedGrams}g`,
      calories: macros.calories,
      protein: macros.protein,
      carbs: macros.carbs,
      fat: macros.fat,
      mealType,
      date: getTodayISO(),
      source: 'search',
    };
    setSavingKey(key);
    setError(null);
    setAdded(null);
    try {
      await addMeal(mealEntry);
      setAdded(`${food.name} (${parsedGrams}g) added to ${mealType}.`);
      setQuery('');
    } catch (e: any) {
      setError(e?.message || 'Could not save that food. Please try again.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleRepeat = async (entry: MealEntry) => {
    if (savingKey) return;
    const key = `recent:${entry.id}`;
    setSavingKey(key);
    setError(null);
    setAdded(null);
    try {
      await addMeal({
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mealType,
        date: getTodayISO(),
      });
      setAdded(`${entry.foodName} added to ${mealType}.`);
    } catch (e: any) {
      setError(e?.message || 'Could not save that food. Please try again.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleFavorite = async (name: string) => {
    try {
      await toggleFavorite(name);
    } catch (e: any) {
      setError(e?.message || 'Could not update favorites.');
    }
  };

  const goManual = () => {
    router.push(`/add-food/manual-entry?mealType=${mealType}&name=${encodeURIComponent(query.trim())}` as any);
  };

  return (
    <SafeAreaView style={s.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={s.header}>
        <Button variant="ghost" size="sm" onPress={() => router.back()} leftIcon={<Text>‹</Text>} accessibilityLabel="Go back">
          Back
        </Button>
        <Text style={s.title}>Search Food</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Input
            placeholder="Search foods (e.g. apple, chicken, dosa)"
            value={query}
            onChangeText={(t) => { setQuery(t); setError(null); }}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            leftIcon={<MaterialCommunityIcons name="magnify" size={20} color={theme.colors.textTertiary} />}
          />

          <Text style={s.sectionLabel}>Add to</Text>
          <SegmentedControl options={MEAL_OPTIONS} value={mealType} onChange={setMealType} />

          <View style={s.row}>
            <Input
              label="Quantity (grams)"
              style={s.gramsInput}
              value={grams}
              onChangeText={(t) => setGrams(t.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
            />
            <Text style={{ color: theme.colors.textTertiary, fontSize: 12, flex: 1, marginTop: 18 }}>
              Macros scale automatically with grams.
            </Text>
          </View>

          {error && (
            <View style={s.error}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          {added && (
            <View style={s.success}>
              <Text style={s.successText}>{added}</Text>
            </View>
          )}

          {query.trim() && results.length === 0 && (
            <>
              <Text style={s.emptyText}>No results for "{query.trim()}". Try another spelling or create a custom food.</Text>
              <Button variant="secondary" onPress={goManual} fullWidth>
                Create "{query.trim().slice(0, 30)}" manually
              </Button>
            </>
          )}

          {!query.trim() && (
            <>
              {recentFoods.length > 0 && (
                <>
                  <Text style={s.sectionLabel}>Recent foods</Text>
                  {recentFoods.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={s.recentRow}
                      onPress={() => handleRepeat(item)}
                      disabled={!!savingKey}
                      accessibilityLabel={`Add ${item.foodName} again to ${mealType}`}
                    >
                      <MaterialCommunityIcons name="history" size={20} color={theme.colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.foodName} numberOfLines={1}>{item.foodName}</Text>
                        <Text style={s.macroLine}>{item.serving}</Text>
                      </View>
                      <Text style={s.cals}>{savingKey === `recent:${item.id}` ? 'Saving…' : `${Math.round(item.calories)} kcal`}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {favoriteEntries.length > 0 && (
                <>
                  <Text style={s.sectionLabel}>Favorites</Text>
                  {favoriteEntries.map((food) => (
                    <TouchableOpacity
                      key={food.name}
                      style={s.recentRow}
                      onPress={() => setQuery(food.name)}
                      accessibilityLabel={`Search ${food.name}`}
                    >
                      <MaterialCommunityIcons name="star" size={20} color={theme.colors.warning} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.foodName} numberOfLines={1}>{food.name}</Text>
                        <Text style={s.macroLine}>{food.serving}</Text>
                      </View>
                      <Text style={s.cals}>{food.calories} kcal</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              <Text style={s.emptyText}>
                Type a food name to see suggestions from the food database. You can also add your own custom food.
              </Text>
              <Button variant="outline" onPress={goManual} fullWidth>
                Add a custom food
              </Button>
            </>
          )}

          {results.map((food) => {
            const macros = scaled(food);
            const isFav = state.favorites.includes(food.name);
            const saving = savingKey === `db:${food.name}`;
            return (
              <Card key={food.name} variant="outlined" padding="md">
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.foodName}>{food.name}</Text>
                    <Text style={s.macroLine}>
                      {food.serving} · {macros.protein}P / {macros.carbs}C / {macros.fat}F
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleToggleFavorite(food.name)}
                    style={s.starButton}
                    accessibilityRole="button"
                    accessibilityLabel={isFav ? `Remove ${food.name} from favorites` : `Add ${food.name} to favorites`}
                  >
                    <MaterialCommunityIcons name={isFav ? 'star' : 'star-outline'} size={22} color={theme.colors.warning} />
                  </TouchableOpacity>
                </View>
                <View style={[s.row, { marginTop: 10, justifyContent: 'space-between' }]}>
                  <Text style={s.cals}>{macros.calories} kcal</Text>
                  <Button
                    variant="primary"
                    size="sm"
                    onPress={() => handleAddFood(food)}
                    loading={saving}
                    disabled={!!savingKey || !gramsValid}
                    accessibilityLabel={`Add ${food.name} ${parsedGrams} grams`}
                  >
                    Add {parsedGrams}g
                  </Button>
                </View>
              </Card>
            );
          })}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
