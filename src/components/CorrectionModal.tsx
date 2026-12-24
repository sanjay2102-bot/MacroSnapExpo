import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemedStyles, useThemeTokens } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { EditableFoodItem } from '@/utils/foodAnalysis';

export type CorrectionWeightSource = 'scale' | 'reference' | 'guess';

interface CorrectionModalProps {
  visible: boolean;
  food: EditableFoodItem | null;
  onClose: () => void;
  onSave: (
    updatedFood: EditableFoodItem,
    meta: { weightSource: CorrectionWeightSource; consent: boolean }
  ) => void;
  onSearch: (query: string) => any[];
}

const COOKING_METHOD_OPTIONS = ['raw', 'boiled', 'steamed', 'grilled', 'roasted', 'fried', 'curry', 'baked', 'other'];

const clampGrams = (n: number) => Math.max(1, Math.min(5000, Math.round(n)));

export function CorrectionModal({ visible, food, onClose, onSave, onSearch }: CorrectionModalProps) {
  const theme = useThemeTokens();
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<any | null>(null);
  const [customName, setCustomName] = useState('');
  const [gramsText, setGramsText] = useState('100');
  const [caloriesText, setCaloriesText] = useState('0');
  const [proteinText, setProteinText] = useState('0');
  const [carbsText, setCarbsText] = useState('0');
  const [fatText, setFatText] = useState('0');
  const [macrosTouched, setMacrosTouched] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ingredientsText, setIngredientsText] = useState('');
  const [cookingMethod, setCookingMethod] = useState('other');
  const [weightSource, setWeightSource] = useState<CorrectionWeightSource>('guess');
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    if (!visible || !food) return;
    const g = clampGrams(food.estimatedGrams || 100);
    setSelectedFood(null);
    setCustomName(food.foodName || food.name || '');
    setGramsText(String(g));
    setCaloriesText(String(food.calories ?? 0));
    setProteinText(String(food.protein ?? 0));
    setCarbsText(String(food.carbs ?? 0));
    setFatText(String(food.fat ?? 0));
    setMacrosTouched(false);
    setSearchResults([]);
    setSearchQuery('');
    setError(null);
    setIngredientsText(
      (food.ingredients || [])
        .filter((i) => i.name)
        .map((i) => (i.grams > 0 ? `${i.name}:${i.grams}` : i.name))
        .join(', ')
    );
    setCookingMethod(food.cookingMethod || 'other');
    setWeightSource(food.scaleSource === 'measured' ? 'scale' : 'guess');
    setConsent(false);
  }, [visible, food]);

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    setSearchResults(text.trim() ? onSearch(text) : []);
  };

  const handleSelectFood = (entry: any) => {
    setSelectedFood(entry);
    setCustomName(entry.name);
    setSearchQuery('');
    setSearchResults([]);
    setError(null);
  };

  const handleGramsChange = (text: string) => {
    const clean = text.replace(/[^0-9]/g, '').slice(0, 4);
    setGramsText(clean);
    // Until the user edits a macro by hand, keep the fields in sync with the
    // per-100g values so changing grams does not leave stale numbers.
    if (!macrosTouched && food && !selectedFood) {
      const g = parseInt(clean, 10) || 0;
      const f = food.per100g;
      if (g > 0 && f) {
        setCaloriesText(String(Math.round((f.calories * g) / 100)));
        setProteinText(String(Math.round(((f.protein * g) / 100) * 10) / 10));
        setCarbsText(String(Math.round(((f.carbs * g) / 100) * 10) / 10));
        setFatText(String(Math.round(((f.fat * g) / 100) * 10) / 10));
      }
    }
  };

  const setMacro = (setter: (v: string) => void) => (text: string) => {
    setMacrosTouched(true);
    setter(text.replace(/[^0-9.]/g, ''));
  };

  const handleSave = () => {
    if (!food) return;
    const name = customName.trim();
    if (!name) {
      setError('Enter a food name.');
      return;
    }
    const grams = parseInt(gramsText, 10);
    if (!Number.isFinite(grams) || grams < 1 || grams > 5000) {
      setError('Weight must be between 1 and 5000 grams.');
      return;
    }

    let updatedFood: EditableFoodItem = { ...food };

    if (selectedFood) {
      // Use database entry. The reference weight lives inside the serving
      // string ("1 plate (250g)"), so parseInt() alone would read "1".
      const refMatch = String(selectedFood.serving ?? '').match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i);
      const refGrams = refMatch ? parseFloat(refMatch[1]) : 100;
      const scale = grams / refGrams;
      const per100g = {
        calories: (selectedFood.calories / refGrams) * 100,
        protein: (selectedFood.protein / refGrams) * 100,
        carbs: (selectedFood.carbs / refGrams) * 100,
        fat: (selectedFood.fat / refGrams) * 100,
      };
      updatedFood = {
        ...food,
        name: selectedFood.name,
        foodName: selectedFood.name,
        estimatedGrams: grams,
        estimatedServing: `${grams}g`,
        servingSize: `${grams}g`,
        calories: Math.round(selectedFood.calories * scale),
        protein: Math.round(selectedFood.protein * scale * 10) / 10,
        carbs: Math.round(selectedFood.carbs * scale * 10) / 10,
        fat: Math.round(selectedFood.fat * scale * 10) / 10,
        per100g,
        dbMatch: true,
        confidence: 1,
        nutritionSource: 'verified',
        nutritionConfidence: 1.0,
        nutritionDetails: `From database: ${selectedFood.name}`,
        ingredients: undefined,
        nutritionLookupFailed: false,
      };
    } else {
      // Custom food: the entered calories/macros are totals for this weight.
      const calories = caloriesText.trim() === '' ? NaN : parseFloat(caloriesText);
      const protein = proteinText.trim() === '' ? 0 : parseFloat(proteinText);
      const carbs = carbsText.trim() === '' ? 0 : parseFloat(carbsText);
      const fat = fatText.trim() === '' ? 0 : parseFloat(fatText);
      if (!Number.isFinite(calories) || calories < 0 || calories > 100000) {
        setError('Enter calories between 0 and 100000 for this weight.');
        return;
      }
      if (
        [protein, carbs, fat].some((n) => !Number.isFinite(n) || n < 0 || n > 1000)
      ) {
        setError('Protein, carbs and fat must be between 0 and 1000 g.');
        return;
      }
      const per100g = {
        calories: (calories / grams) * 100,
        protein: (protein / grams) * 100,
        carbs: (carbs / grams) * 100,
        fat: (fat / grams) * 100,
      };
      updatedFood = {
        ...food,
        name,
        foodName: name,
        estimatedGrams: grams,
        estimatedServing: `${grams}g`,
        servingSize: `${grams}g`,
        calories: Math.round(calories * 10) / 10,
        protein: Math.round(protein * 10) / 10,
        carbs: Math.round(carbs * 10) / 10,
        fat: Math.round(fat * 10) / 10,
        per100g,
        dbMatch: false,
        nutritionSource: 'estimated',
        nutritionConfidence: 0.3,
        nutritionDetails: `Custom entry for "${name}"`,
        ingredients: undefined,
        nutritionLookupFailed: false,
      };
    }

    // Ingredients text: "rice:150, oil:10" (grams optional). These are kept
    // for display and feedback; totals still come from the calories/macros.
    const parsedIngredients = ingredientsText
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [rawName, rawGrams] = part.split(':').map((s) => s.trim());
        const grams = rawGrams ? parseFloat(rawGrams) : 0;
        return {
          name: rawName,
          grams: Number.isFinite(grams) && grams > 0 ? Math.round(grams) : 0,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          dbMatch: false,
        };
      })
      .filter((i) => i.name.length > 0)
      .slice(0, 20);
    updatedFood = {
      ...updatedFood,
      cookingMethod,
      ingredients: parsedIngredients.length > 0 ? parsedIngredients : undefined,
    };

    setError(null);
    onSave(updatedFood, { weightSource, consent });
  };

  const s = useThemedStyles((t) => ({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' as const },
    modal: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.borderRadius.xl,
      borderTopRightRadius: t.borderRadius.xl,
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingTop: t.spacing[4],
      paddingBottom: t.spacing[6] + insets.bottom,
      maxHeight: '90%' as const,
      ...t.shadows.xl,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: t.colors.borderMedium,
      alignSelf: 'center' as const,
      marginBottom: t.spacing[3],
    },
    title: {
      ...t.typography.headlineSmall,
      color: t.colors.textPrimary,
      marginBottom: t.spacing[3],
      textAlign: 'center' as const,
    },
    form: { gap: t.spacing[3], paddingBottom: t.spacing[2] },
    helper: { ...t.typography.bodySmall, color: t.colors.textTertiary },
    resultItem: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      minHeight: 48,
      padding: t.spacing[3],
      backgroundColor: t.colors.surfaceHover,
      borderRadius: t.borderRadius.md,
      marginBottom: t.spacing[2],
    },
    resultName: { ...t.typography.titleMedium, color: t.colors.textPrimary },
    resultServing: { ...t.typography.bodySmall, color: t.colors.textSecondary, marginTop: 2 },
    selectedBox: {
      backgroundColor: t.colors.primaryLight,
      borderRadius: t.borderRadius.md,
      padding: t.spacing[3],
    },
    selectedText: { ...t.typography.bodyMedium, color: t.colors.primary, fontWeight: '600' as const },
    inputRow: { flexDirection: 'row' as const, gap: t.spacing[3] },
    half: { flex: 1 },
    errorBox: { backgroundColor: t.colors.errorLight, padding: t.spacing[3], borderRadius: t.borderRadius.md },
    errorText: { color: t.colors.error, ...t.typography.bodyMedium },
    buttons: { flexDirection: 'row' as const, gap: t.spacing[3], marginTop: t.spacing[2] },
    button: { flex: 1 },
  }));

  return (
    <Modal visible={visible && !!food} transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={s.modal} testID="correction-modal">
          <View style={s.handle} />
          <Text style={s.title}>Correct Food</Text>
          <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Input
              label="Search Food Database"
              placeholder="e.g., chicken, rice, roti"
              value={searchQuery}
              onChangeText={handleSearch}
              autoCorrect={false}
              variant="outlined"
            />
            {searchResults.length > 0 && (
              <View>
                {searchResults.slice(0, 8).map((entry) => (
                  <TouchableOpacity
                    key={entry.name}
                    onPress={() => handleSelectFood(entry)}
                    style={s.resultItem}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${entry.name} from database`}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={s.resultName}>{entry.name}</Text>
                      <Text style={s.resultServing}>{entry.serving} · {entry.calories} kcal</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.textTertiary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {selectedFood ? (
              <View style={s.selectedBox}>
                <Text style={s.selectedText}>Using database: {selectedFood.name}</Text>
                <Text style={[s.helper, { marginTop: 4 }]}>
                  {selectedFood.serving} = {selectedFood.calories} kcal. Nutrition scales with the grams below.
                </Text>
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => { setSelectedFood(null); setSearchQuery(''); }}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                >
                  Use custom values instead
                </Button>
              </View>
            ) : (
              <Text style={s.helper}>Not in the database? Enter values for the weight below. A photo cannot show exact weight, cooking oil, or hidden ingredients.</Text>
            )}

            <Input
              label="Food Name"
              placeholder="Food name"
              value={customName}
              onChangeText={setCustomName}
              maxLength={80}
              editable={!selectedFood}
              variant="outlined"
            />

            <Input
              label="Weight (grams)"
              placeholder="e.g., 150"
              value={gramsText}
              onChangeText={handleGramsChange}
              keyboardType="number-pad"
              maxLength={4}
              variant="outlined"
            />

            {!selectedFood && (
              <>
                <View style={s.inputRow}>
                  <Input
                    style={s.half}
                    label="Calories (kcal)"
                    placeholder="e.g., 250"
                    value={caloriesText}
                    onChangeText={setMacro(setCaloriesText)}
                    keyboardType="decimal-pad"
                    variant="outlined"
                  />
                  <Input
                    style={s.half}
                    label="Protein (g)"
                    placeholder="e.g., 12"
                    value={proteinText}
                    onChangeText={setMacro(setProteinText)}
                    keyboardType="decimal-pad"
                    variant="outlined"
                  />
                </View>
                <View style={s.inputRow}>
                  <Input
                    style={s.half}
                    label="Carbs (g)"
                    placeholder="e.g., 30"
                    value={carbsText}
                    onChangeText={setMacro(setCarbsText)}
                    keyboardType="decimal-pad"
                    variant="outlined"
                  />
                  <Input
                    style={s.half}
                    label="Fat (g)"
                    placeholder="e.g., 8"
                    value={fatText}
                    onChangeText={setMacro(setFatText)}
                    keyboardType="decimal-pad"
                    variant="outlined"
                  />
                </View>
                <Text style={s.helper}>These values are totals for the weight above, not per 100 g.</Text>
              </>
            )}

            <Input
              label="Ingredients (optional)"
              placeholder="e.g., rice:150, chicken:80, oil:10"
              value={ingredientsText}
              onChangeText={setIngredientsText}
              autoCorrect={false}
              variant="outlined"
            />
            <Text style={s.helper}>
              Separate with commas. Grams are optional. Totals still come from calories and macros above.
            </Text>

            <Text style={[s.helper, { color: theme.colors.textSecondary, fontWeight: '600' }]}>Cooking method</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {COOKING_METHOD_OPTIONS.map((method) => {
                const active = cookingMethod === method;
                return (
                  <TouchableOpacity
                    key={method}
                    onPress={() => setCookingMethod(method)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceHover,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Cooking method ${method}`}
                  >
                    <Text style={{ color: active ? theme.colors.textOnPrimary : theme.colors.textPrimary, fontSize: 13, fontWeight: '600' }}>
                      {method}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[s.helper, { color: theme.colors.textSecondary, fontWeight: '600' }]}>How do you know the weight?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([
                { label: 'Kitchen scale', value: 'scale' as const },
                { label: 'Known-size object / AR', value: 'reference' as const },
                { label: 'My best guess', value: 'guess' as const },
              ]).map((option) => {
                const active = weightSource === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    onPress={() => setWeightSource(option.value)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: active ? theme.colors.primary : theme.colors.surfaceHover,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Weight source ${option.label}`}
                  >
                    <Text style={{ color: active ? theme.colors.textOnPrimary : theme.colors.textPrimary, fontSize: 13, fontWeight: '600' }}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center' }}
              onPress={() => setConsent((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              accessibilityLabel="Share this correction and photo to improve MacroSnap"
            >
              <MaterialCommunityIcons
                name={consent ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={22}
                color={consent ? theme.colors.primary : theme.colors.textTertiary}
                style={{ marginRight: 8 }}
              />
              <Text style={{ color: theme.colors.textSecondary, fontSize: 12, flex: 1 }}>
                Share this correction and photo to improve MacroSnap. Leave unchecked to keep the photo private.
              </Text>
            </TouchableOpacity>

            {error && (
              <View style={s.errorBox}>
                <Text style={s.errorText}>{error}</Text>
              </View>
            )}

            <View style={s.buttons}>
              <Button variant="outline" size="md" onPress={onClose} style={s.button}>
                Cancel
              </Button>
              <Button variant="primary" size="md" onPress={handleSave} style={s.button}>
                Save Correction
              </Button>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
