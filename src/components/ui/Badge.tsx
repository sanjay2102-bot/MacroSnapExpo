// ============================================================================
// Badge Component
// Small status indicators and labels
// ============================================================================

import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemedStyles, useThemeTokens, Colors } from '@/theme';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'neutral';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  style?: ViewStyle | ViewStyle[];
  textStyle?: TextStyle | TextStyle[];
  testID?: string;
}

const sizeConfig = {
  sm: { paddingHorizontal: 6, paddingVertical: 2, fontSize: 10, borderRadius: 8, dotSize: 6, gap: 4 },
  md: { paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, borderRadius: 10, dotSize: 8, gap: 5 },
  lg: { paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, borderRadius: 12, dotSize: 10, gap: 6 },
} as const;

export const Badge = ({
  children,
  variant = 'neutral',
  size = 'md',
  dot = false,
  style,
  textStyle,
  testID,
}: BadgeProps) => {
  const config = sizeConfig[size];

  const themedStyles = useThemedStyles((theme) => ({
    base: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: config.gap,
      paddingHorizontal: config.paddingHorizontal,
      paddingVertical: config.paddingVertical,
      borderRadius: config.borderRadius,
    },
    primary: {
      backgroundColor: theme.colors.primaryLight,
    },
    secondary: {
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.borderMedium,
    },
    success: {
      backgroundColor: theme.colors.successLight,
    },
    warning: {
      backgroundColor: theme.colors.warningLight,
    },
    error: {
      backgroundColor: theme.colors.errorLight,
    },
    neutral: {
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.borderMedium,
    },
    text: {
      fontSize: config.fontSize,
      fontWeight: '600' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
    primaryText: { color: theme.colors.primary },
    secondaryText: { color: theme.colors.textSecondary },
    successText: { color: theme.colors.success },
    warningText: { color: theme.colors.warning },
    errorText: { color: theme.colors.error },
    neutralText: { color: theme.colors.textSecondary },
    dot: {
      width: config.dotSize,
      height: config.dotSize,
      borderRadius: config.dotSize / 2,
    },
    primaryDot: { backgroundColor: theme.colors.primary },
    secondaryDot: { backgroundColor: theme.colors.textSecondary },
    successDot: { backgroundColor: theme.colors.success },
    warningDot: { backgroundColor: theme.colors.warning },
    errorDot: { backgroundColor: theme.colors.error },
    neutralDot: { backgroundColor: theme.colors.textTertiary },
  }));

  const variantStyles = {
    primary: themedStyles.primary,
    secondary: themedStyles.secondary,
    success: themedStyles.success,
    warning: themedStyles.warning,
    error: themedStyles.error,
    neutral: themedStyles.neutral,
  };

  const textStyles = {
    primary: themedStyles.primaryText,
    secondary: themedStyles.secondaryText,
    success: themedStyles.successText,
    warning: themedStyles.warningText,
    error: themedStyles.errorText,
    neutral: themedStyles.neutralText,
  };

  const dotStyles = {
    primary: themedStyles.primaryDot,
    secondary: themedStyles.secondaryDot,
    success: themedStyles.successDot,
    warning: themedStyles.warningDot,
    error: themedStyles.errorDot,
    neutral: themedStyles.neutralDot,
  };

  return (
    <View style={[themedStyles.base, variantStyles[variant], style]} testID={testID}>
      {dot && <View style={[themedStyles.dot, dotStyles[variant]]} />}
      <Text style={[themedStyles.text, textStyles[variant], textStyle]}>{children}</Text>
    </View>
  );
};

// Meal type badge
export interface MealTypeBadgeProps {
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  size?: 'sm' | 'md';
  showIcon?: boolean;
  style?: ViewStyle | ViewStyle[];
}

export const MealTypeBadge = ({
  mealType,
  size = 'md',
  showIcon = false,
  style,
}: MealTypeBadgeProps) => {
  const theme = useThemeTokens();
  const themedStyles = useThemedStyles((theme) => ({
    container: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 4,
      paddingHorizontal: size === 'sm' ? 8 : 10,
      paddingVertical: size === 'sm' ? 3 : 4,
      borderRadius: size === 'sm' ? 10 : 12,
    },
    breakfast: { backgroundColor: `${theme.colors.breakfast}15` },
    lunch: { backgroundColor: `${theme.colors.lunch}15` },
    dinner: { backgroundColor: `${theme.colors.dinner}15` },
    snack: { backgroundColor: `${theme.colors.snack}15` },
    text: {
      fontSize: size === 'sm' ? 11 : 12,
      fontWeight: '600' as const,
      textTransform: 'capitalize' as const,
    },
    breakfastText: { color: theme.colors.breakfast },
    lunchText: { color: theme.colors.lunch },
    dinnerText: { color: theme.colors.dinner },
    snackText: { color: theme.colors.snack },
  }));

  const mealConfig = {
    breakfast: { label: 'Breakfast', iconName: 'weather-sunny' },
    lunch: { label: 'Lunch', iconName: 'weather-sunny' },
    dinner: { label: 'Dinner', iconName: 'weather-night' },
    snack: { label: 'Snack', iconName: 'apple' },
  };

  const config = mealConfig[mealType];
  const iconSize = size === 'sm' ? 10 : 12;

  // Get the meal-specific text color style using bracket notation
  const mealTextStyle = themedStyles[`${mealType}Text` as keyof typeof themedStyles];

  return (
    <View style={[themedStyles.container, themedStyles[mealType], style]}>
      {showIcon && (
        <MaterialCommunityIcons
          name={config.iconName as any}
          size={iconSize}
          color={Colors[mealType as keyof typeof Colors]}
        />
      )}
      <Text style={[themedStyles.text, mealTextStyle]}>{config.label}</Text>
    </View>
  );
};