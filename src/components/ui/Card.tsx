// ============================================================================
// Card Component
// Versatile card container with multiple variants
// ============================================================================

import React from 'react';
import { View, Pressable, ViewStyle, StyleSheet } from 'react-native';
import { useThemedStyles } from '@/theme';
import { Title, Body } from './Typography';

export interface CardProps {
  children: React.ReactNode;
  variant?: 'elevated' | 'outlined' | 'filled' | 'ghost';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  onPress?: () => void;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link' | 'none';
}

export const Card = ({
  children,
  variant = 'elevated',
  padding = 'md',
  onPress,
  style,
  testID,
  accessibilityLabel,
  accessibilityRole,
}: CardProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    base: {
      borderRadius: theme.borderRadius.lg,
    },
    elevated: {
      backgroundColor: theme.colors.surface,
      ...theme.shadows.sm,
    },
    outlined: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.borderLight,
    },
    filled: {
      backgroundColor: theme.colors.background,
    },
    ghost: {
      backgroundColor: 'transparent',
    },
    paddingNone: { padding: 0 },
    paddingSm: { padding: theme.spacing[3] },
    paddingMd: { padding: theme.spacing[4] },
    paddingLg: { padding: theme.spacing[6] },
    interactive: {
      ...theme.shadows.md,
    },
  }));

  const isInteractive = !!onPress;
  const paddingKey = `padding${padding.charAt(0).toUpperCase() + padding.slice(1)}` as keyof typeof themedStyles;
  const baseStyle = [themedStyles.base, themedStyles[variant], themedStyles[paddingKey]];

  if (isInteractive && variant !== 'ghost') {
    baseStyle.push(themedStyles.interactive);
  }

  if (isInteractive) {
    return (
      <Pressable
        style={[...baseStyle, style]}
        onPress={onPress}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={accessibilityRole || 'button'}
        accessible={!!accessibilityLabel || !!accessibilityRole}
        android_ripple={{ color: '#00000020' }}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[...baseStyle, style]} testID={testID}>
      {children}
    </View>
  );
};

// Section card - for larger content sections
export interface SectionCardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  variant?: 'elevated' | 'outlined' | 'filled';
  style?: ViewStyle | ViewStyle[];
}

export const SectionCard = ({
  children,
  title,
  subtitle,
  action,
  variant = 'elevated',
  style,
}: SectionCardProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    container: {
      borderRadius: theme.borderRadius.lg,
    },
    elevated: {
      backgroundColor: theme.colors.surface,
      ...theme.shadows.sm,
    },
    outlined: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.borderLight,
    },
    filled: {
      backgroundColor: theme.colors.background,
    },
    header: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      marginBottom: theme.spacing[3],
    },
    content: {
      paddingTop: title ? 0 : theme.spacing[1],
    },
    textPrimary: theme.colors.textPrimary,
    textSecondary: theme.colors.textSecondary,
  }));

  const containerStyle = [themedStyles.container, themedStyles[variant], style];

  return (
    <View style={containerStyle}>
      {(title || action) && (
        <View style={[themedStyles.header, { paddingHorizontal: 16, paddingTop: 16, paddingBottom: title ? 8 : 16 }]}>
          {title && (
            <View>
              <Title style={{ color: themedStyles.textPrimary }}>
                {title}
              </Title>
              {subtitle && (
                <Body style={{ color: themedStyles.textSecondary, marginTop: 2 }}>
                  {subtitle}
                </Body>
              )}
            </View>
          )}
          {action}
        </View>
      )}
      <View style={[themedStyles.content, { paddingHorizontal: 16, paddingBottom: 16 }]}>
        {children}
      </View>
    </View>
  );
};