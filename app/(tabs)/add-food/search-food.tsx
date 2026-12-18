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

  const results = useMemo(() => (query.trim() ? searchFoods(query).slice(0, 30) : []), [query]);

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
    content: { padding: t.layout.screenPaddingHorizontal, gap: t.spacing[3], paddingBottom: t.spacing[8] },
    sectionLabel: { fontSize: 12, fontWeight: '700' as const, color: t.colors.textSecondary, textTransform: 'uppercase' as const, letterSpacing: 0.5, marginTop: t.spacing[2] },
    foodName: { ...t.typography.titleMedium, color: t.colors.textPrimary },
    macroLine: { ...t.typography.bodySmall, color: t.colors.textSecondary, marginTop: 2 },
    cals: { ...t.typography.numericSmall, color: t.colors.primary },
    row: { flexDirection: 'row' as const, alignItems: 'center', gap: t.spacing[2] },
    emptyText: { ...t.typography.bodyMedium, color: t.colors.textSecondary, textAlign: 'center' as const, paddingVertical: t.spacing[6] },
    success: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    successText: { color: t.colors.success, fontSize: 13, fontWeight: '700' as const },
    gramsInput: { width: 110 },
  }));

  const parsedGrams = Math.max(1, Math.min(5000, Math.round(parseFloat(grams) || 100)));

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

  const handleAddFood = (food: FoodDBEntry) => {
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
    addMeal(mealEntry);
    setAdded(`${food.name} (${parsedGrams}g) added to ${mealType}.`);
    setQuery('');
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <Button variant="ghost" size="sm" onPress={() => router.back()} leftIcon={<Text>‹</Text>}>
          Back
        </Button>
        <Text style={s.title}>Search Food</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <Input
            placeholder="Search foods (e.g. apple, chicken, dosa)"
            value={query}
            onChangeText={setQuery}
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
              onChangeText={(t) => setGrams(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
            />
            <Text style={{ color: theme.colors.textTertiary, fontSize: 12, flex: 1, marginTop: 18 }}>
              Macros scale automatically with grams.
            </Text>
          </View>

          {added && (
            <View style={s.success}>
              <Text style={s.successText}>{added}</Text>
            </View>
          )}

          {query.trim() && results.length === 0 && (
            <Text style={s.emptyText}>No results for "{query}". Try another term or add it manually.</Text>
          )}

          {!query.trim() && (
            <Text style={s.emptyText}>Type a food name to see suggestions from the food database.</Text>
          )}

          {results.map((food) => {
            const macros = scaled(food);
            const isFav = state.favorites.includes(food.name);
            return (
              <Card key={food.name} variant="outlined" padding="md">
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.foodName}>{food.name}</Text>
                    <Text style={s.macroLine}>
                      {food.serving} · {macros.protein}P / {macros.carbs}C / {macros.fat}F
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => toggleFavorite(food.name)} hitSlop={10} accessibilityLabel={isFav ? `Remove ${food.name} from favorites` : `Add ${food.name} to favorites`}>
                    <MaterialCommunityIcons name={isFav ? 'star' : 'star-outline'} size={22} color={theme.colors.warning} />
                  </TouchableOpacity>
                </View>
                <View style={[s.row, { marginTop: 10, justifyContent: 'space-between' }]}>
                  <Text style={s.cals}>{macros.calories} kcal</Text>
                  <Button variant="primary" size="sm" onPress={() => handleAddFood(food)}>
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
