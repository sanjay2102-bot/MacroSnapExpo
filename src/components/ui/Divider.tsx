// ============================================================================
// Divider Component
// Visual separators
// ============================================================================

import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useThemedStyles } from '@/theme';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  variant?: 'solid' | 'dashed';
  length?: number | 'full';
  label?: string;
  labelPosition?: 'start' | 'center' | 'end';
  color?: string;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
}

export const Divider = ({
  orientation = 'horizontal',
  variant = 'solid',
  length = 'full',
  label,
  labelPosition = 'center',
  color,
  style,
  testID,
}: DividerProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    horizontal: {
      width: length === 'full' ? '100%' : (length as number),
      height: 1,
      backgroundColor: variant === 'dashed' ? 'transparent' : (color || theme.colors.borderLight),
      borderTopWidth: variant === 'dashed' ? 1 : 0,
      borderStyle: variant === 'dashed' ? 'dashed' as const : 'solid' as const,
      borderColor: color || theme.colors.borderLight,
    } as ViewStyle,
    vertical: {
      height: length === 'full' ? '100%' : (length as number),
      width: 1,
      backgroundColor: variant === 'dashed' ? 'transparent' : (color || theme.colors.borderLight),
      borderLeftWidth: variant === 'dashed' ? 1 : 0,
      borderStyle: variant === 'dashed' ? 'dashed' as const : 'solid' as const,
      borderColor: color || theme.colors.borderLight,
    } as ViewStyle,
    withLabel: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 12,
    },
    label: {
      fontSize: 12,
      color: theme.colors.textTertiary,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
      whiteSpace: 'nowrap' as const,
    },
  }));

  if (label) {
    const labelStyle = [themedStyles.label, { color: color || themedStyles.label.color }];

    if (orientation === 'horizontal') {
      return (
        <View style={[themedStyles.withLabel, style]} testID={testID}>
          {labelPosition !== 'end' && (
            <View
              style={[themedStyles.horizontal, { flex: labelPosition === 'center' ? 1 : 0 }] as (ViewStyle | ViewStyle[])}
            />
          )}
          <Text style={labelStyle}>{label}</Text>
          {labelPosition !== 'start' && (
            <View
              style={[themedStyles.horizontal, { flex: labelPosition === 'center' ? 1 : 0 }] as (ViewStyle | ViewStyle[])}
            />
          )}
        </View>
      );
    }
  }

  if (orientation === 'horizontal') {
    const horizontalStyle: ViewStyle[] = [
      themedStyles.horizontal,
      { borderColor: color || themedStyles.horizontal.borderColor } as ViewStyle,
    ];
    if (Array.isArray(style)) {
      horizontalStyle.push(...style);
    } else if (style) {
      horizontalStyle.push(style);
    }
    return (
      <View style={horizontalStyle.filter(Boolean)} testID={testID} />
    );
  }

  const verticalStyle: ViewStyle[] = [
    themedStyles.vertical,
    { borderColor: color || themedStyles.vertical.borderColor } as ViewStyle,
  ];
  if (Array.isArray(style)) {
    verticalStyle.push(...style);
  } else if (style) {
    verticalStyle.push(style);
  }
  return (
    <View style={verticalStyle.filter(Boolean)} testID={testID} />
  );
};

// Section divider with more visual weight
export interface SectionDividerProps {
  label?: string;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
}

export const SectionDivider = ({ label, style, testID }: SectionDividerProps) => {
  return (
    <Divider
      orientation="horizontal"
      variant="solid"
      length="full"
      label={label}
      labelPosition="start"
      style={[{ marginVertical: 16 }, style].filter(Boolean) as (ViewStyle | ViewStyle[])}
      testID={testID}
    />
  );
};