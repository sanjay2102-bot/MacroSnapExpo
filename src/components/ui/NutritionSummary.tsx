// ============================================================================
// Nutrition Summary Component
// Displays calories ring + macro progress bars at top of diary/dashboard
// ============================================================================

import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Display, Label } from '@/components/ui/Typography';
import { useThemedStyles } from '@/theme';
import { LinearProgress } from './ProgressBar';

export const NutritionSummary = ({
  dailyGoal,
  consumed,
}: {
  dailyGoal?: { calories: number; protein: number; carbs: number; fat: number };
  consumed: { calories: number; protein: number; carbs: number; fat: number };
}) => {
  const themedStyles = useThemedStyles((theme) => ({
      container: {
        marginHorizontal: theme.layout.screenPaddingHorizontal,
        marginBottom: theme.layout.sectionSpacing,
      },
      trackColor: theme.colors.borderLight,
      calorieRing: {
        alignItems: 'center' as const,
        marginBottom: theme.spacing[4],
      },
      calorieText: {
        ...theme.typography.numericLarge,
        color: theme.colors.textPrimary,
        includeFontPadding: false,
      },
      calorieSubtext: {
        ...theme.typography.bodyMedium,
        color: theme.colors.textTertiary,
        marginTop: theme.spacing[1],
      },
      macroRow: {
        flexDirection: 'row' as const,
        gap: theme.spacing[3],
        paddingHorizontal: theme.spacing[1],
      },
      macroCard: {
        flex: 1,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing[3],
        ...theme.shadows.xs,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
      },
      macroHeader: {
        flexDirection: 'row' as const,
        justifyContent: 'space-between' as const,
        alignItems: 'center' as const,
      },
      macroLabel: {
        ...theme.typography.labelMedium,
        textTransform: 'uppercase' as const,
        letterSpacing: 0.5,
      },
      macroValue: {
        ...theme.typography.numericSmall,
        includeFontPadding: false,
      },
      macroUnit: {
        ...theme.typography.caption,
        color: theme.colors.textTertiary,
      },
      progressBarContainer: {
        height: 6,
        borderRadius: 3,
        backgroundColor: theme.colors.borderLight,
        marginTop: theme.spacing[1],
        overflow: 'hidden' as const,
      },
      proteinColor: theme.colors.protein,
      carbsColor: theme.colors.carbs,
      fatColor: theme.colors.fat,
      // Expose raw theme values for direct access in JSX
      spacing: theme.spacing,
      layout: theme.layout,
    }));

  // Calculate progress values
  const caloriesProgress = dailyGoal ? Math.min(consumed.calories / dailyGoal.calories, 1) : 0;
  const proteinProgress = dailyGoal ? Math.min(consumed.protein / dailyGoal.protein, 1) : 0;
  const carbsProgress = dailyGoal ? Math.min(consumed.carbs / dailyGoal.carbs, 1) : 0;
  const fatProgress = dailyGoal ? Math.min(consumed.fat / dailyGoal.fat, 1) : 0;

  return (
    <View style={themedStyles.container} testID="nutrition-summary">
      {/* Calorie Ring */}
      <View style={themedStyles.calorieRing}>
        <LinearProgress
          progress={caloriesProgress}
          height={10}
          progressColor={themedStyles.proteinColor}
          trackColor={themedStyles.trackColor}
          style={{ width: '100%', height: '100%' }}
        />
        <View style={{ position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
          <Display style={themedStyles.calorieText}>{consumed.calories}</Display>
          <Label style={themedStyles.calorieSubtext}>kcal consumed</Label>
        </View>
      </View>

      {/* Macro Progress Bars */}
      <View style={themedStyles.macroRow} testID="macro-bars">
        {['protein', 'carbs', 'fat'].map((macro) => {
          const progress = macro === 'protein' ? proteinProgress : macro === 'carbs' ? carbsProgress : fatProgress;
          const macroColor = macro === 'protein' ? themedStyles.proteinColor : macro === 'carbs' ? themedStyles.carbsColor : themedStyles.fatColor;
          const macroLabel = macro === 'protein' ? 'Protein' : macro === 'carbs' ? 'Carbs' : 'Fat';

          return (
            <View key={macro} style={themedStyles.macroCard} testID={`macro-${macro}`}>
              <View style={themedStyles.macroHeader}>
                <Label style={[themedStyles.macroLabel, { color: macroColor }]}>
                  {macroLabel}
                </Label>
              </View>
              <View style={{ marginTop: themedStyles.spacing[1], flexDirection: 'row' as const, alignItems: 'baseline' as const, gap: themedStyles.spacing[1] }}>
                <Display style={themedStyles.macroValue}>{Math.round(consumed[macro as keyof typeof consumed] as number)}</Display>
                <Label style={themedStyles.macroUnit}>
                  {dailyGoal?.[macro as keyof typeof dailyGoal] as number || 0}g
                </Label>
              </View>
              {/* Progress bar filled portion */}
              <View style={themedStyles.progressBarContainer}>
                <View style={{ height: '100%' as const, borderRadius: 3, backgroundColor: macroColor, width: `${progress * 100}%` as const }} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};