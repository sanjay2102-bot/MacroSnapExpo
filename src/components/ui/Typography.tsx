// ============================================================================
// Typography Component
// Consistent text styling across the app
// ============================================================================

import React from 'react';
import { Text, TextStyle, StyleSheet } from 'react-native';
import { useThemedStyles, TypographyToken } from '@/theme';

interface TypographyProps {
  variant?: TypographyToken;
  children: React.ReactNode;
  style?: TextStyle | TextStyle[];
  numberOfLines?: number;
  ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip';
  selectable?: boolean;
  accessibilityLabel?: string;
}

const variantStyleMap: Record<TypographyToken, TextStyle> = {
  // Display
  displayLarge: { fontSize: 57, fontWeight: '700' as const, lineHeight: 64, letterSpacing: -0.25 },
  displayMedium: { fontSize: 45, fontWeight: '700' as const, lineHeight: 52, letterSpacing: 0 },
  displaySmall: { fontSize: 36, fontWeight: '700' as const, lineHeight: 44, letterSpacing: 0 },

  // Headline
  headlineLarge: { fontSize: 32, fontWeight: '700' as const, lineHeight: 40, letterSpacing: 0 },
  headlineMedium: { fontSize: 28, fontWeight: '600' as const, lineHeight: 36, letterSpacing: 0 },
  headlineSmall: { fontSize: 24, fontWeight: '600' as const, lineHeight: 32, letterSpacing: 0 },

  // Title
  titleLarge: { fontSize: 22, fontWeight: '600' as const, lineHeight: 28, letterSpacing: 0 },
  titleMedium: { fontSize: 16, fontWeight: '600' as const, lineHeight: 24, letterSpacing: 0.15 },
  titleSmall: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20, letterSpacing: 0.1 },

  // Body
  bodyLarge: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24, letterSpacing: 0.5 },
  bodyMedium: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20, letterSpacing: 0.25 },
  bodySmall: { fontSize: 12, fontWeight: '400' as const, lineHeight: 16, letterSpacing: 0.4 },

  // Label
  labelLarge: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20, letterSpacing: 0.1 },
  labelMedium: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16, letterSpacing: 0.5 },
  labelSmall: { fontSize: 11, fontWeight: '500' as const, lineHeight: 16, letterSpacing: 0.5 },

  // Numeric
  numericLarge: { fontSize: 48, fontWeight: '700' as const, lineHeight: 56, letterSpacing: -0.5 },
  numericMedium: { fontSize: 32, fontWeight: '700' as const, lineHeight: 40, letterSpacing: -0.25 },
  numericSmall: { fontSize: 24, fontWeight: '600' as const, lineHeight: 32 },

  // Caption
  caption: { fontSize: 10, fontWeight: '400' as const, lineHeight: 12, letterSpacing: 0.5 },
};

export const Typography = ({
  variant = 'bodyMedium',
  children,
  style,
  numberOfLines,
  ellipsizeMode = 'tail',
  selectable = false,
  accessibilityLabel,
}: TypographyProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    text: {
      color: theme.colors.textPrimary,
      ...variantStyleMap[variant],
    },
    secondary: {
      color: theme.colors.textSecondary,
      ...variantStyleMap[variant],
    },
    tertiary: {
      color: theme.colors.textTertiary,
      ...variantStyleMap[variant],
    },
    onPrimary: {
      color: theme.colors.textOnPrimary,
      ...variantStyleMap[variant],
    },
    error: {
      color: theme.colors.error,
      ...variantStyleMap[variant],
    },
    success: {
      color: theme.colors.success,
      ...variantStyleMap[variant],
    },
    warning: {
      color: theme.colors.warning,
      ...variantStyleMap[variant],
    },
    primary: {
      color: theme.colors.primary,
      ...variantStyleMap[variant],
    },
  }));

  // Determine color variant from style prop or default to primary
  const getColorStyle = (styleProp?: TextStyle | TextStyle[]) => {
    if (!styleProp) return themedStyles.text;
    const styles = Array.isArray(styleProp) ? styleProp : [styleProp];
    for (const s of styles) {
      if (s && typeof s === 'object' && 'color' in s) {
        const color = (s as any).color;
        if (color === 'secondary') return themedStyles.secondary;
        if (color === 'tertiary') return themedStyles.tertiary;
        if (color === 'onPrimary') return themedStyles.onPrimary;
        if (color === 'error') return themedStyles.error;
        if (color === 'success') return themedStyles.success;
        if (color === 'warning') return themedStyles.warning;
        if (color === 'primary') return themedStyles.primary;
      }
    }
    return themedStyles.text;
  };

  const colorStyle = getColorStyle(style);

  return (
    <Text
      style={[
        colorStyle,
        style,
      ]}
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
      selectable={selectable}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Text>
  );
};

// Convenience components for common patterns
export const Display = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="displaySmall" style={style} {...props}>{children}</Typography>;

export const Headline = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="headlineSmall" style={style} {...props}>{children}</Typography>;

export const Title = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="titleMedium" style={style} {...props}>{children}</Typography>;

export const Body = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="bodyMedium" style={style} {...props}>{children}</Typography>;

export const Label = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="labelMedium" style={style} {...props}>{children}</Typography>;

export const Caption = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="bodySmall" style={style} {...props}>{children}</Typography>;

export const Numeric = ({ children, style, ...props }: Omit<TypographyProps, 'variant'>) =>
  <Typography variant="numericMedium" style={style} {...props}>{children}</Typography>;