import { View, Text, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/Primitives';
import { MealType } from '@/models';
import { getTodayISO } from '@/utils/nutrition';

const MEAL_TYPE_OPTIONS: { label: string; value: MealType }[] = [
  { label: 'Breakfast', value: MealType.BREAKFAST },
  { label: 'Lunch', value: MealType.LUNCH },
  { label: 'Dinner', value: MealType.DINNER },
  { label: 'Snack', value: MealType.SNACK },
];

function isValidMealType(v: unknown): v is MealType {
  return typeof v === 'string' && (Object.values(MealType) as string[]).includes(v);
}

export default function ManualEntryScreen() {
  const { addMeal } = useAppContext();
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ mealType?: string; name?: string }>();
  const [foodName, setFoodName] = useState(typeof params.name === 'string' ? params.name : '');
  const [grams, setGrams] = useState('');
  const [servingSize, setServingSize] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [notes, setNotes] = useState('');
  const [mealType, setMealType] = useState<MealType>(isValidMealType(params.mealType) ? params.mealType : MealType.LUNCH);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [lastSaved, setLastSaved] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const themedStyles = useThemedStyles((t) => ({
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
    label: { ...t.typography.labelMedium, color: t.colors.textSecondary, textTransform: 'uppercase' as const, letterSpacing: 0.5 },
    helper: { ...t.typography.bodySmall, color: t.colors.textTertiary, marginTop: -t.spacing[1] },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, ...t.typography.bodyMedium },
    successBox: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md, gap: t.spacing[2] },
    successText: { color: t.colors.success, ...t.typography.bodyMedium, fontWeight: '700' as const },
  }));

  const validate = () => {
    if (!foodName.trim()) return 'Please enter a food name.';
    const serving = servingSize.trim() || (grams.trim() ? `${grams.trim()}g` : '');
    if (!serving) return 'Please enter a serving size or grams.';
    const g = grams.trim() === '' ? null : parseFloat(grams);
    const c = parseFloat(calories);
    const p = protein.trim() === '' ? 0 : parseFloat(protein);
    const cb = carbs.trim() === '' ? 0 : parseFloat(carbs);
    const f = fat.trim() === '' ? 0 : parseFloat(fat);
    if (g !== null && (!Number.isFinite(g) || g <= 0 || g > 5000)) return 'Grams must be between 0 and 5000.';
    if (!Number.isFinite(c) || c < 0 || c > 100000) return 'Enter calories between 0 and 100000.';
    if (!Number.isFinite(p) || p < 0 || p > 1000) return 'Enter protein between 0 and 1000 g.';
    if (!Number.isFinite(cb) || cb < 0 || cb > 1000) return 'Enter carbs between 0 and 1000 g.';
    if (!Number.isFinite(f) || f < 0 || f > 1000) return 'Enter fat between 0 and 1000 g.';
    return null;
  };

  const resetForm = () => {
    setFoodName('');
    setGrams('');
    setServingSize('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setNotes('');
  };

  const handleSave = async () => {
    if (isSaving) return;
    setSaved(false);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    const serving = servingSize.trim() || `${grams.trim()}g`;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      foodName: foodName.trim().slice(0, 80),
      serving: serving.slice(0, 40),
      calories: Math.round(parseFloat(calories) * 10) / 10,
      protein: protein.trim() === '' ? 0 : parseFloat(protein),
      carbs: carbs.trim() === '' ? 0 : parseFloat(carbs),
      fat: fat.trim() === '' ? 0 : parseFloat(fat),
      mealType,
      date: getTodayISO(),
      source: 'manual' as const,
      ...(notes.trim() ? { notes: notes.trim().slice(0, 300) } : {}),
    };
    setError(null);
    setIsSaving(true);
    try {
      // Wait until the entry is actually written to storage.
      await addMeal(entry);
      setSaved(true);
      setLastSaved(`${entry.foodName} added to ${mealType}.`);
      resetForm();
    } catch (e: any) {
      // Keep all entered values so the user can retry without retyping.
      setError(e?.message || 'Could not save this food. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={themedStyles.container} edges={['top', 'bottom', 'left', 'right']}>
      <View style={themedStyles.header}>
        <Button variant="ghost" size="sm" onPress={() => router.back()} leftIcon={<Text>‹</Text>}>
          Back
        </Button>
        <Text style={themedStyles.title}>Custom Food</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={themedStyles.content} keyboardShouldPersistTaps="handled">
          <Input
            label="Food name"
            placeholder="e.g. Grilled Chicken"
            value={foodName}
            onChangeText={(t) => { setFoodName(t); setSaved(false); }}
            maxLength={80}
            variant="outlined"
          />
          <Input
            label="Serving size (optional if grams entered)"
            placeholder="e.g. 1 cup, 1 bowl"
            value={servingSize}
            onChangeText={setServingSize}
            maxLength={40}
            variant="outlined"
          />
          <Input
            label="Grams (optional)"
            placeholder="e.g. 150"
            keyboardType="decimal-pad"
            value={grams}
            onChangeText={(t) => setGrams(t.replace(/[^0-9.]/g, ''))}
            variant="outlined"
          />
          <Text style={themedStyles.helper}>Decimals are allowed. Calories can be 0 (for example, water or black coffee).</Text>
          <Input
            label="Calories (kcal)"
            placeholder="e.g. 250"
            keyboardType="decimal-pad"
            value={calories}
            onChangeText={(t) => setCalories(t.replace(/[^0-9.]/g, ''))}
            variant="outlined"
          />
          <Input
            label="Protein (g)"
            placeholder="e.g. 30"
            keyboardType="decimal-pad"
            value={protein}
            onChangeText={(t) => setProtein(t.replace(/[^0-9.]/g, ''))}
            variant="outlined"
          />
          <Input
            label="Carbs (g)"
            placeholder="e.g. 25"
            keyboardType="decimal-pad"
            value={carbs}
            onChangeText={(t) => setCarbs(t.replace(/[^0-9.]/g, ''))}
            variant="outlined"
          />
          <Input
            label="Fat (g)"
            placeholder="e.g. 10"
            keyboardType="decimal-pad"
            value={fat}
            onChangeText={(t) => setFat(t.replace(/[^0-9.]/g, ''))}
            variant="outlined"
          />
          <Input
            label="Note (optional)"
            placeholder="e.g. restaurant, extra oil, homemade"
            value={notes}
            onChangeText={setNotes}
            multiline
            maxLength={300}
            inputStyle={{ minHeight: 84, textAlignVertical: 'top' }}
            variant="outlined"
          />

          <Text style={themedStyles.label}>Meal type</Text>
          <SegmentedControl options={MEAL_TYPE_OPTIONS} value={mealType} onChange={setMealType} />

          {error && (
            <View style={themedStyles.errorBox}>
              <Text style={themedStyles.errorText}>{error}</Text>
            </View>
          )}
          {saved && (
            <View style={themedStyles.successBox}>
              <Text style={themedStyles.successText}>{lastSaved}</Text>
              <Button variant="secondary" size="sm" onPress={() => router.back()}>
                Done
              </Button>
            </View>
          )}

          <Button variant="primary" onPress={handleSave} loading={isSaving} disabled={isSaving} fullWidth>
            Save Food
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
