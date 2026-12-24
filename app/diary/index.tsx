import React, { useState, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { MealType, MealEntry, DailyGoal } from '@/models';
import { getTodayISO, shiftDate, formatDateLabel } from '@/utils/nutrition';

// UI Components
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Badge, MealTypeBadge } from '@/components/ui/Badge';
import { LinearProgress, CircularProgress } from '@/components/ui/ProgressBar';
import { Display, Headline, Title, Body, Label, Caption, Numeric } from '@/components/ui/Typography';
import { Divider } from '@/components/ui/Divider';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Input } from '@/components/ui/Input';
import { confirmAction, notify } from '@/utils/confirm';

const mealOrder: MealType[] = [MealType.BREAKFAST, MealType.LUNCH, MealType.DINNER, MealType.SNACK];

const mealConfig = {
  [MealType.BREAKFAST]: { label: 'Breakfast', icon: 'weather-sunny', color: 'breakfast' },
  [MealType.LUNCH]: { label: 'Lunch', icon: 'weather-sunny', color: 'lunch' },
  [MealType.DINNER]: { label: 'Dinner', icon: 'weather-night', color: 'dinner' },
  [MealType.SNACK]: { label: 'Snacks', icon: 'apple', color: 'snack' },
} as const;

const macroConfig = {
  protein: { label: 'Protein', color: 'protein', unit: 'g' },
  carbs: { label: 'Carbs', color: 'carbs', unit: 'g' },
  fat: { label: 'Fat', color: 'fat', unit: 'g' },
} as const;

// ============================================================================
// Nutrition Summary Component
// ============================================================================
interface NutritionSummaryProps {
  dailyGoal: DailyGoal | null;
  consumed: { calories: number; protein: number; carbs: number; fat: number };
  exerciseCalories?: number;
}

const NutritionSummary = ({ dailyGoal, consumed, exerciseCalories = 0 }: NutritionSummaryProps) => {
  const theme = useTheme();
  const themedStyles = useThemedStyles((themeTokens) => ({
    container: {
      marginHorizontal: themeTokens.layout.screenPaddingHorizontal,
      marginBottom: themeTokens.layout.sectionSpacing,
    },
    calorieRing: {
      alignItems: 'center' as const,
      marginBottom: themeTokens.spacing[4],
    },
    calorieText: {
      ...themeTokens.typography.numericLarge,
      color: themeTokens.colors.textPrimary,
      includeFontPadding: false,
    },
    calorieSubtext: {
      ...themeTokens.typography.bodyMedium,
      color: themeTokens.colors.textTertiary,
      marginTop: themeTokens.spacing[1],
    },
    macroRow: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[3],
      paddingHorizontal: themeTokens.spacing[1],
    },
    macroCard: {
      flex: 1,
      backgroundColor: themeTokens.colors.surface,
      borderRadius: themeTokens.borderRadius.lg,
      padding: themeTokens.spacing[3],
      ...themeTokens.shadows.xs,
      borderWidth: 1,
      borderColor: themeTokens.colors.borderLight,
    },
    macroBar: {
      height: 6,
      borderRadius: 3,
      backgroundColor: themeTokens.colors.borderLight,
      overflow: 'hidden' as const,
      marginTop: themeTokens.spacing[2],
    },
    macroFill: {
      height: '100%' as const,
      borderRadius: 3,
    },
    macroHeader: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
    },
    macroLabel: {
      ...themeTokens.typography.labelMedium,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
    macroValue: {
      ...themeTokens.typography.numericSmall,
      includeFontPadding: false,
    },
    macroUnit: {
      ...themeTokens.typography.caption,
      color: themeTokens.colors.textTertiary,
    },
  }));

  // Net intake = food calories - exercise calories. Remaining uses net.
  const netCalories = consumed.calories - exerciseCalories;
  const remainingCalories = dailyGoal ? dailyGoal.calories - netCalories : 0;
  const grams = (n: number) => Math.round(n * 10) / 10;
  const caloriesProgress = dailyGoal && dailyGoal.calories > 0 ? Math.min(Math.max(netCalories, 0) / dailyGoal.calories, 1) : 0;
  const proteinProgress = dailyGoal ? Math.min(consumed.protein / dailyGoal.protein, 1) : 0;
  const carbsProgress = dailyGoal ? Math.min(consumed.carbs / dailyGoal.carbs, 1) : 0;
  const fatProgress = dailyGoal ? Math.min(consumed.fat / dailyGoal.fat, 1) : 0;

  return (
    <View style={themedStyles.container} testID="nutrition-summary">
      <View style={themedStyles.calorieRing}>
        <CircularProgress
          progress={caloriesProgress}
          size={120}
          strokeWidth={10}
          progressColor={theme.colors.primary}
          trackColor={theme.colors.borderLight}
          showPercentage={false}
        >
          <View style={{ alignItems: 'center' }}>
            <Numeric style={themedStyles.calorieText}>{Math.round(consumed.calories)}</Numeric>
            <Label style={themedStyles.calorieSubtext}>kcal eaten</Label>
          </View>
        </CircularProgress>
        {(dailyGoal || exerciseCalories > 0) && (
          <Caption style={{ ...themedStyles.calorieSubtext, marginTop: theme.spacing[2], textAlign: 'center' }}>
            {dailyGoal
              ? `${Math.abs(Math.round(remainingCalories))} kcal ${remainingCalories < 0 ? 'over' : 'remaining'} of ${dailyGoal.calories}`
              : `${Math.round(remainingCalories)} kcal remaining`}
            {exerciseCalories > 0 || dailyGoal ? `\nFood ${Math.round(consumed.calories)} − Exercise ${Math.round(exerciseCalories)} = Net ${Math.round(netCalories)} kcal` : ''}
          </Caption>
        )}
      </View>

      <View style={themedStyles.macroRow} testID="macro-bars">
        {(['protein', 'carbs', 'fat'] as const).map((macro) => {
          const progress = macro === 'protein' ? proteinProgress : macro === 'carbs' ? carbsProgress : fatProgress;
          const config = macroConfig[macro];
          const goal = dailyGoal?.[macro] || 0;
          const consumedValue = consumed[macro as keyof typeof consumed];

          return (
            <View key={macro} style={themedStyles.macroCard} testID={`macro-${macro}`}>
              <View style={themedStyles.macroHeader}>
                <Label style={[themedStyles.macroLabel, { color: theme.colors[config.color] }]}>
                  {config.label}
                </Label>
              </View>
              <View style={{ marginTop: theme.spacing[1], flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing[1] }}>
                <Numeric style={themedStyles.macroValue}>{Math.round(consumedValue)}</Numeric>
                <Label style={themedStyles.macroUnit}>/{goal}{config.unit}</Label>
              </View>
              <View style={themedStyles.macroBar}>
                <View
                  style={[
                    themedStyles.macroFill,
                    { backgroundColor: theme.colors[config.color], width: `${progress * 100}%` as const },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

// ============================================================================
// Food Row Component - Tap to edit, long press for delete
// ============================================================================
interface FoodRowProps {
  meal: MealEntry;
  onPress: () => void;
  onDelete: () => void;
}

const FoodRow = ({ meal, onPress, onDelete }: FoodRowProps) => {
  const theme = useTheme();
  const themedStyles = useThemedStyles((themeTokens) => ({
    container: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      padding: themeTokens.spacing[3],
      backgroundColor: themeTokens.colors.surface,
      borderRadius: themeTokens.borderRadius.lg,
      borderWidth: 1,
      borderColor: themeTokens.colors.borderLight,
      gap: themeTokens.spacing[3],
      minHeight: themeTokens.touchTarget.comfortable,
    },
    foodIcon: {
      width: 44,
      height: 44,
      borderRadius: themeTokens.borderRadius.md,
      backgroundColor: themeTokens.colors.primaryLight,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    foodInfo: {
      flex: 1,
      minWidth: 0,
    },
    foodName: {
      ...themeTokens.typography.titleMedium,
      color: themeTokens.colors.textPrimary,
      flexWrap: 'wrap' as const,
    },
    foodServing: {
      ...themeTokens.typography.bodySmall,
      color: themeTokens.colors.textTertiary,
      marginTop: themeTokens.spacing[1],
    },
    foodNotes: {
      ...themeTokens.typography.bodySmall,
      color: themeTokens.colors.textSecondary,
      marginTop: themeTokens.spacing[1],
      fontStyle: 'italic' as const,
    },
    nutrition: {
      alignItems: 'flex-end' as const,
    },
    calories: {
      ...themeTokens.typography.numericMedium,
      color: themeTokens.colors.textPrimary,
      includeFontPadding: false,
    },
    kcalLabel: {
      ...themeTokens.typography.labelSmall,
      color: themeTokens.colors.textTertiary,
    },
    macrosRow: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[2],
      marginTop: themeTokens.spacing[1],
    },
    macro: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: themeTokens.spacing[1],
    },
    macroValue: {
      ...themeTokens.typography.labelSmall,
      fontWeight: '600' as const,
    },
    macroLabel: {
      ...themeTokens.typography.labelSmall,
      color: themeTokens.colors.textTertiary,
      textTransform: 'lowercase' as const,
    },
    badge: {
      marginLeft: themeTokens.spacing[1],
    },
  }));

  const config = mealConfig[meal.mealType];

  const handleLongPress = () => {
    confirmAction({
      title: 'Delete Meal',
      message: `Remove "${meal.foodName}" from your diary?`,
      confirmText: 'Delete',
      destructive: true,
      onConfirm: onDelete,
    });
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={handleLongPress}
      activeOpacity={0.7}
      style={themedStyles.container}
      testID={`food-row-${meal.id}`}
      accessibilityLabel={`${meal.foodName}, ${meal.calories} calories${meal.notes?.trim() ? `, note: ${meal.notes.trim()}` : ''}`}
      accessibilityHint="Double tap to edit, long press to delete"
    >
      <View style={themedStyles.foodIcon}>
        <MaterialCommunityIcons name={config.icon as any} size={22} color={theme.colors[config.color]} />
      </View>
      <View style={themedStyles.foodInfo}>
        <Title style={themedStyles.foodName} numberOfLines={2}>{meal.foodName}</Title>
        <Body style={themedStyles.foodServing}>{meal.serving}</Body>
        {!!meal.notes?.trim() && (
          <Body style={themedStyles.foodNotes} numberOfLines={3}>Note: {meal.notes.trim()}</Body>
        )}
      </View>
      <View style={themedStyles.nutrition}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
          <Numeric style={themedStyles.calories}>{meal.calories}</Numeric>
          <Caption style={themedStyles.kcalLabel}>kcal</Caption>
        </View>
        <View style={themedStyles.macrosRow}>
          <View style={themedStyles.macro}>
            <Label style={[themedStyles.macroValue as any, { color: theme.colors[macroConfig.protein.color] }]}>{Math.round(meal.protein)}</Label>
            <Caption style={themedStyles.macroLabel}>p</Caption>
          </View>
          <View style={themedStyles.macro}>
            <Label style={[themedStyles.macroValue, { color: theme.colors[macroConfig.carbs.color] }]}>{Math.round(meal.carbs)}</Label>
            <Caption style={themedStyles.macroLabel}>c</Caption>
          </View>
          <View style={themedStyles.macro}>
            <Label style={[themedStyles.macroValue, { color: theme.colors[macroConfig.fat.color] }]}>{Math.round(meal.fat)}</Label>
            <Caption style={themedStyles.macroLabel}>f</Caption>
          </View>
        </View>
      </View>
      <MealTypeBadge mealType={meal.mealType} size="sm" style={themedStyles.badge} />
    </TouchableOpacity>
  );
};

// ============================================================================
// Empty Meal State Component
// ============================================================================
interface EmptyMealStateProps {
  mealType: MealType;
  onAdd: () => void;
}

const EmptyMealState = ({ mealType, onAdd }: EmptyMealStateProps) => {
  const theme = useTheme();
  const themedStyles = useThemedStyles((themeTokens) => ({
    container: {
      padding: themeTokens.spacing[5],
      alignItems: 'center' as const,
      backgroundColor: themeTokens.colors.surface,
      borderRadius: themeTokens.borderRadius.lg,
      borderWidth: 1,
      borderColor: themeTokens.colors.borderLight,
      borderStyle: 'dashed' as const,
    },
    icon: {
      fontSize: 32,
      marginBottom: themeTokens.spacing[2],
    },
    text: {
      ...themeTokens.typography.bodyMedium,
      color: themeTokens.colors.textSecondary,
      textAlign: 'center' as const,
      marginBottom: themeTokens.spacing[3],
    },
    button: {
      marginTop: themeTokens.spacing[1],
    },
  }));

  const config = mealConfig[mealType];

  return (
    <View style={themedStyles.container} testID={`empty-${mealType}`}>
      <MaterialCommunityIcons name={config.icon as any} size={40} color={theme.colors[config.color]} style={themedStyles.icon} />
      <Body style={themedStyles.text}>
        No {config.label.toLowerCase()} logged yet
      </Body>
      <Button
        title={`Add ${config.label}`}
        variant="secondary"
        onPress={onAdd}
        style={themedStyles.button}
      />
    </View>
  );
};

// ============================================================================
// Meal Section Component
// ============================================================================
interface MealSectionProps {
  mealType: MealType;
  meals: MealEntry[];
  onAddMeal: (mealType: MealType) => void;
  onEditMeal: (meal: MealEntry) => void;
  onDeleteMeal: (meal: MealEntry) => void;
}

const MealSection = ({ mealType, meals, onAddMeal, onEditMeal, onDeleteMeal }: MealSectionProps) => {
  const theme = useTheme();
  const themedStyles = useThemedStyles((themeTokens) => ({
    container: {
      marginBottom: themeTokens.layout.sectionSpacing,
    },
    header: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      marginBottom: themeTokens.spacing[3],
      paddingHorizontal: themeTokens.spacing[1],
    },
    headerLeft: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: themeTokens.spacing[2],
    },
    mealTitle: {
      ...themeTokens.typography.headlineSmall,
      color: themeTokens.colors.textPrimary,
      flexWrap: 'wrap' as const,
    },
    mealCount: {
      ...themeTokens.typography.bodyMedium,
      color: themeTokens.colors.textTertiary,
    },
    addButton: {
      paddingHorizontal: 0,
    },
    listContainer: {
      gap: themeTokens.spacing[2],
    },
  }));

  const config = mealConfig[mealType];
  const mealMeals = meals.filter((m) => m.mealType === mealType);
  const mealCalories = mealMeals.reduce((sum, m) => sum + m.calories, 0);

  return (
    <View style={themedStyles.container} testID={`meal-section-${mealType}`}>
      <View style={themedStyles.header}>
        <View style={themedStyles.headerLeft}>
          <MealTypeBadge mealType={mealType} size="md" showIcon />
          <View>
            <Title style={themedStyles.mealTitle}>{config.label}</Title>
            <Caption style={themedStyles.mealCount}>
              {mealMeals.length} item{mealMeals.length !== 1 ? 's' : ''} · {mealCalories} kcal
            </Caption>
          </View>
        </View>
        <Button
          variant="ghost"
          leftIcon={<MaterialCommunityIcons name={"plus" as any} size={16} />}
          onPress={() => onAddMeal(mealType)}
          style={themedStyles.addButton}
        >
          Add
        </Button>
      </View>

      <Card variant="ghost" style={themedStyles.listContainer}>
        {mealMeals.length > 0 ? (
          mealMeals.map((item) => (
            <FoodRow
              key={item.id}
              meal={item}
              onPress={() => onEditMeal(item)}
              onDelete={() => onDeleteMeal(item)}
            />
          ))
        ) : (
          <EmptyMealState mealType={mealType} onAdd={() => onAddMeal(mealType)} />
        )}
      </Card>
    </View>
  );
};

// ============================================================================
// Add / Edit Meal Modal
// ============================================================================
interface AddMealModalProps {
  visible: boolean;
  date: string;
  onClose: () => void;
  onSave: (meal: MealEntry) => Promise<void>;
  initialMeal?: MealEntry;
}

const AddMealModal = ({ visible, date, onClose, onSave, initialMeal }: AddMealModalProps) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const themedStyles = useThemedStyles((themeTokens) => ({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end' as const,
    },
    modal: {
      backgroundColor: themeTokens.colors.surface,
      borderTopLeftRadius: themeTokens.borderRadius.xl,
      borderTopRightRadius: themeTokens.borderRadius.xl,
      paddingHorizontal: themeTokens.layout.screenPaddingHorizontal,
      paddingTop: themeTokens.spacing[4],
      paddingBottom: themeTokens.spacing[6] + insets.bottom,
      maxHeight: '88%' as const,
      ...themeTokens.shadows.xl,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: themeTokens.colors.borderMedium,
      alignSelf: 'center' as const,
      marginBottom: themeTokens.spacing[4],
    },
    title: {
      ...themeTokens.typography.headlineSmall,
      color: themeTokens.colors.textPrimary,
      marginBottom: themeTokens.spacing[4],
      textAlign: 'center' as const,
    },
    formContainer: {
      gap: themeTokens.spacing[3],
    },
    inputRow: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[3],
    },
    halfInput: {
      flex: 1,
    },
    buttons: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[3],
      marginTop: themeTokens.spacing[2],
    },
    button: {
      flex: 1,
    },
    mealTypeSelector: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[2],
      flexWrap: 'wrap' as const,
    },
    mealTypeButton: {
      flex: 1,
      minWidth: 80,
    },
  }));

  const [formData, setFormData] = useState({
    foodName: initialMeal?.foodName || '',
    serving: initialMeal?.serving || '',
    calories: initialMeal?.calories?.toString() || '',
    protein: initialMeal?.protein?.toString() || '',
    carbs: initialMeal?.carbs?.toString() || '',
    fat: initialMeal?.fat?.toString() || '',
    mealType: initialMeal?.mealType || MealType.LUNCH,
    notes: initialMeal?.notes || '',
  });

  // Resync when the meal to edit changes or the modal opens.
  React.useEffect(() => {
    if (!visible) return;
    setFormData({
      foodName: initialMeal?.foodName || '',
      serving: initialMeal?.serving || '',
      calories: initialMeal?.calories?.toString() || '',
      protein: initialMeal?.protein?.toString() || '',
      carbs: initialMeal?.carbs?.toString() || '',
      fat: initialMeal?.fat?.toString() || '',
      mealType: initialMeal?.mealType || MealType.LUNCH,
      notes: initialMeal?.notes || '',
    });
    setSaveError(null);
    setSaving(false);
  }, [initialMeal, visible]);

  if (!visible) return null;

  const handleSave = async () => {
    if (saving) return;
    const name = formData.foodName.trim();
    const cal = parseFloat(formData.calories);
    const protein = formData.protein.trim() === '' ? 0 : parseFloat(formData.protein);
    const carbs = formData.carbs.trim() === '' ? 0 : parseFloat(formData.carbs);
    const fat = formData.fat.trim() === '' ? 0 : parseFloat(formData.fat);
    if (!name || !Number.isFinite(cal) || cal < 0 || cal > 100000) {
      setSaveError('Enter a food name and a calorie amount between 0 and 100000.');
      return;
    }
    if ([protein, carbs, fat].some((n) => !Number.isFinite(n) || n < 0)) {
      setSaveError('Protein, carbs and fat must be 0 or more.');
      return;
    }
    const meal: MealEntry = {
      id: initialMeal?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      foodName: name,
      serving: formData.serving.trim() || '1 serving',
      calories: Math.round(cal * 10) / 10,
      protein,
      carbs,
      fat,
      mealType: formData.mealType,
      date,
      source: initialMeal?.source || 'manual',
      ...(formData.notes.trim() ? { notes: formData.notes.trim().slice(0, 300) } : {}),
    };
    setSaveError(null);
    setSaving(true);
    try {
      await onSave(meal);
      onClose();
    } catch (e: any) {
      // Keep the modal and every field so nothing the user typed is lost.
      setSaveError(e?.message || 'Could not save this meal. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={themedStyles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <View style={themedStyles.modal} testID="add-meal-modal">
        <View style={themedStyles.handle} />
        <Headline style={themedStyles.title}>
          {initialMeal ? 'Edit Meal' : 'Quick Add Meal'}
        </Headline>

        <ScrollView contentContainerStyle={themedStyles.formContainer} keyboardShouldPersistTaps="handled">
          <View style={themedStyles.inputRow}>
            <Input
              style={themedStyles.halfInput}
              label="Calories"
              placeholder="e.g., 250"
              value={formData.calories}
              onChangeText={(text) => setFormData({ ...formData, calories: text })}
              keyboardType="numeric"
              variant="outlined"
            />
            <Input
              style={themedStyles.halfInput}
              label="Serving"
              placeholder="e.g., 1 cup"
              value={formData.serving}
              onChangeText={(text) => setFormData({ ...formData, serving: text })}
              variant="outlined"
            />
          </View>

          <Input
            label="Food Name"
            placeholder="e.g., Grilled Chicken Breast"
            value={formData.foodName}
            onChangeText={(text) => setFormData({ ...formData, foodName: text })}
            variant="outlined"
          />

          <View style={themedStyles.inputRow}>
            <Input
              style={themedStyles.halfInput}
              label="Protein (g)"
              placeholder="e.g., 30"
              value={formData.protein}
              onChangeText={(text) => setFormData({ ...formData, protein: text })}
              keyboardType="decimal-pad"
              variant="outlined"
            />
            <Input
              style={themedStyles.halfInput}
              label="Carbs (g)"
              placeholder="e.g., 25"
              value={formData.carbs}
              onChangeText={(text) => setFormData({ ...formData, carbs: text })}
              keyboardType="decimal-pad"
              variant="outlined"
            />
          </View>

          <Input
            label="Fat (g)"
            placeholder="e.g., 10"
            value={formData.fat}
            onChangeText={(text) => setFormData({ ...formData, fat: text })}
            keyboardType="decimal-pad"
            variant="outlined"
          />

          <Input
            label="Note (optional)"
            placeholder="e.g., homemade, extra oil, ate half"
            value={formData.notes}
            onChangeText={(text) => setFormData({ ...formData, notes: text })}
            multiline
            maxLength={300}
            inputStyle={{ minHeight: 84, textAlignVertical: 'top' }}
            variant="outlined"
          />

          <Label style={{ ...theme.typography.labelMedium, marginBottom: theme.spacing[1] }}>Meal Type</Label>
          <View style={themedStyles.mealTypeSelector}>
            {mealOrder.map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setFormData({ ...formData, mealType: type })}
                style={[
                  themedStyles.mealTypeButton,
                  formData.mealType === type && { backgroundColor: theme.colors.primaryLight, borderColor: theme.colors.primary },
                ]}
              >
                <MealTypeBadge mealType={type} size="sm" showIcon />
              </TouchableOpacity>
            ))}
          </View>

          {saveError && (
            <View style={{ backgroundColor: theme.colors.errorLight, padding: theme.spacing[3], borderRadius: theme.borderRadius.md }}>
              <Text style={{ color: theme.colors.error, fontSize: 13 }}>{saveError}</Text>
            </View>
          )}

          <View style={themedStyles.buttons}>
            <Button
              variant="outline"
              size="md"
              onPress={saving ? undefined : onClose}
              disabled={saving}
              style={themedStyles.button}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onPress={handleSave}
              loading={saving}
              disabled={saving}
              style={themedStyles.button}
            >
              {initialMeal ? 'Save Changes' : 'Add Meal'}
            </Button>
          </View>
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};


// ============================================================================
// Main Diary Screen
// ============================================================================
export default function DiaryScreen() {
  const { state, addMeal, updateMeal, removeMeal, getExerciseCaloriesForDate } = useAppContext();
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [showAddMealModal, setShowAddMealModal] = useState(false);
  const [mealToEdit, setMealToEdit] = useState<MealEntry | undefined>(undefined);
  const theme = useTheme();

  // Meals + totals for the selected date only.
  const dayMeals = state.meals.filter((m) => (m.date || '').slice(0, 10) === selectedDate);
  const consumed = dayMeals.reduce(
    (acc, meal) => ({
      calories: acc.calories + meal.calories,
      protein: acc.protein + meal.protein,
      carbs: acc.carbs + meal.carbs,
      fat: acc.fat + meal.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const handleAddMeal = useCallback(
    (mealType: MealType) => {
      // Open the Add Food tab with this meal preselected.
      router.push(`/add-food?mealType=${mealType}` as any);
    },
    [router]
  );

  const handleEditMeal = useCallback((meal: MealEntry) => {
    setMealToEdit(meal);
    setShowAddMealModal(true);
  }, []);

  const exerciseCalories = getExerciseCaloriesForDate(selectedDate);
  // Match the dashboard's default goal so a new account still sees remaining calories.
  const dailyGoal: DailyGoal = state.dailyGoal || {
    id: 'default',
    calories: 2200,
    protein: 150,
    carbs: 250,
    fat: 70,
    date: getTodayISO(),
  };

  const handleDeleteMeal = useCallback((meal: MealEntry) => {
    void removeMeal(meal.id).catch((e: any) => {
      notify('Could not delete', e?.message || 'Please try again.');
    });
  }, [removeMeal]);

  const handleSaveMeal = useCallback(async (meal: MealEntry) => {
    // Errors propagate to AddMealModal, which keeps the form open and shows
    // the message so the user does not lose what they typed.
    if (mealToEdit) {
      await updateMeal(meal);
    } else {
      await addMeal(meal);
    }
    setMealToEdit(undefined);
  }, [mealToEdit, addMeal, updateMeal]);

  const handleCloseModal = useCallback(() => {
    setShowAddMealModal(false);
    setMealToEdit(undefined);
  }, []);

  const goToPrevDay = () => setSelectedDate((d) => shiftDate(d, -1));
  const goToNextDay = () => setSelectedDate((d) => (d >= getTodayISO() ? d : shiftDate(d, 1)));
  const isToday = selectedDate === getTodayISO();

  const themedStyles = useThemedStyles((themeTokens) => ({
    container: {
      flex: 1,
      backgroundColor: themeTokens.colors.background,
    },
    scrollContent: {
      paddingBottom: themeTokens.layout.sectionSpacing + 80,
    },
    header: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      paddingHorizontal: themeTokens.layout.screenPaddingHorizontal,
      paddingVertical: themeTokens.spacing[3],
    },
    headerTitle: {
      ...themeTokens.typography.headlineMedium,
      color: themeTokens.colors.textPrimary,
    },
    headerActions: {
      flexDirection: 'row' as const,
      gap: themeTokens.spacing[2],
    },
    dayNav: {
      flexDirection: 'row' as const,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: themeTokens.layout.screenPaddingHorizontal,
      marginVertical: themeTokens.spacing[2],
      paddingHorizontal: themeTokens.spacing[3],
      paddingVertical: themeTokens.spacing[2],
      backgroundColor: themeTokens.colors.surface,
      borderRadius: themeTokens.borderRadius.lg,
      borderWidth: 1,
      borderColor: themeTokens.colors.borderLight,
    },
    dayLabel: {
      ...themeTokens.typography.titleMedium,
      color: themeTokens.colors.textPrimary,
      textAlign: 'center' as const,
    },
    daySub: {
      ...themeTokens.typography.labelSmall,
      color: themeTokens.colors.textTertiary,
      textAlign: 'center' as const,
    },
    divider: {
      marginHorizontal: themeTokens.layout.screenPaddingHorizontal,
    },
  }));

  return (
    <SafeAreaView style={themedStyles.container} testID="diary-screen">
      <View style={themedStyles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <IconButton
            icon={<MaterialCommunityIcons name="arrow-left" size={22} color={theme.colors.textPrimary} />}
            onPress={() => router.back()}
            accessibilityLabel="Go back"
          />
          <Headline style={themedStyles.headerTitle}>Food Diary</Headline>
        </View>
        <View style={themedStyles.headerActions}>
          <Button
            variant="primary"
            leftIcon={<MaterialCommunityIcons name={"plus" as any} size={18} />}
            onPress={() => router.push('/add-food')}
            style={{ marginLeft: theme.spacing[1] }}
          >
            Add Food
          </Button>
        </View>
      </View>

      <View style={themedStyles.dayNav}>
        <IconButton icon={<MaterialCommunityIcons name="chevron-left" size={22} />} onPress={goToPrevDay} accessibilityLabel="Previous day" />
        <TouchableOpacity onPress={() => !isToday && setSelectedDate(getTodayISO())} style={{ flex: 1, alignItems: 'center' }}>
          <Text style={themedStyles.dayLabel}>{isToday ? 'Today' : formatDateLabel(selectedDate)}</Text>
          <Text style={themedStyles.daySub}>{isToday ? formatDateLabel(selectedDate) : 'Tap for today'}</Text>
        </TouchableOpacity>
        <IconButton
          icon={<MaterialCommunityIcons name="chevron-right" size={22} color={isToday ? theme.colors.borderMedium : theme.colors.textPrimary} />}
          onPress={goToNextDay}
          disabled={isToday}
          accessibilityLabel="Next day"
        />
      </View>

      <Divider style={themedStyles.divider} />

      <FlatList
        data={[{ id: 'nutrition' }, ...mealOrder.map((type) => ({ id: type }))]}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          if (item.id === 'nutrition') {
            return (
              <NutritionSummary
                dailyGoal={dailyGoal}
                consumed={consumed}
                exerciseCalories={exerciseCalories}
              />
            );
          }
          return (
            <MealSection
              mealType={item.id as MealType}
              meals={dayMeals}
              onAddMeal={handleAddMeal}
              onEditMeal={handleEditMeal}
              onDeleteMeal={handleDeleteMeal}
            />
          );
        }}
        contentContainerStyle={themedStyles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      <AddMealModal
        visible={showAddMealModal}
        date={selectedDate}
        onClose={handleCloseModal}
        onSave={handleSaveMeal}
        initialMeal={mealToEdit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({});
