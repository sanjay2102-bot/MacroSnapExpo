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
  const params = useLocalSearchParams<{ mealType?: string }>();
  const [foodName, setFoodName] = useState('');
  const [servingSize, setServingSize] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [mealType, setMealType] = useState<MealType>(isValidMealType(params.mealType) ? params.mealType : MealType.LUNCH);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [lastSaved, setLastSaved] = useState('');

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
    content: { padding: t.layout.screenPaddingHorizontal, gap: t.spacing[3], paddingBottom: t.spacing[6] },
    label: { ...t.typography.labelMedium, color: t.colors.textSecondary, textTransform: 'uppercase' as const, letterSpacing: 0.5 },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, ...t.typography.bodyMedium },
    successBox: { backgroundColor: t.colors.successLight, padding: t.spacing[3], borderRadius: t.borderRadius.md, gap: t.spacing[2] },
    successText: { color: t.colors.success, ...t.typography.bodyMedium, fontWeight: '700' as const },
  }));

  const validate = () => {
    if (!foodName.trim()) return 'Please enter a food name';
    if (!servingSize.trim()) return 'Please enter a serving size';
    const c = parseFloat(calories);
    const p = parseFloat(protein);
    const cb = parseFloat(carbs);
    const f = parseFloat(fat);
    if (isNaN(c) || c < 0) return 'Please enter a valid calorie count';
    if (isNaN(p) || p < 0) return 'Please enter a valid protein amount';
    if (isNaN(cb) || cb < 0) return 'Please enter a valid carb amount';
    if (isNaN(f) || f < 0) return 'Please enter a valid fat amount';
    return null;
  };

  const handleSave = () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      setSaved(false);
      return;
    }
    addMeal({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      foodName: foodName.trim(),
      serving: servingSize.trim(),
      calories: parseFloat(calories),
      protein: parseFloat(protein),
      carbs: parseFloat(carbs),
      fat: parseFloat(fat),
      mealType,
      date: getTodayISO(),
      source: 'manual',
    });
    setError(null);
    setSaved(true);
    setLastSaved(`${foodName.trim()} added to ${mealType}.`);
    setFoodName('');
    setServingSize('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
  };

  return (
    <SafeAreaView style={themedStyles.container}>
      <View style={themedStyles.header}>
        <Button variant="ghost" size="sm" onPress={() => router.back()} leftIcon={<Text>‹</Text>}>
          Back
        </Button>
        <Text style={themedStyles.title}>Custom Food</Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={themedStyles.content} keyboardShouldPersistTaps="handled">
          <Input label="Food name" placeholder="e.g. Grilled Chicken" value={foodName} onChangeText={setFoodName} variant="outlined" />
          <Input label="Serving size" placeholder="e.g. 1 cup, 100g" value={servingSize} onChangeText={setServingSize} variant="outlined" />
          <Input label="Calories (kcal)" placeholder="e.g. 250" keyboardType="numeric" value={calories} onChangeText={setCalories} variant="outlined" />
          <Input label="Protein (g)" placeholder="e.g. 30" keyboardType="decimal-pad" value={protein} onChangeText={setProtein} variant="outlined" />
          <Input label="Carbs (g)" placeholder="e.g. 25" keyboardType="decimal-pad" value={carbs} onChangeText={setCarbs} variant="outlined" />
          <Input label="Fat (g)" placeholder="e.g. 10" keyboardType="decimal-pad" value={fat} onChangeText={setFat} variant="outlined" />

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

          <Button variant="primary" onPress={handleSave} fullWidth>
            Save Food
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
