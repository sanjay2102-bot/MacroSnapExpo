// ============================================================================
// Button Component
// Polished button with multiple variants and states
// ============================================================================

import React, { isValidElement } from 'react';
import {
  Pressable,
  Text,
  View,
  ViewStyle,
  TextStyle,
  StyleSheet,
  ActivityIndicator,
  GestureResponderEvent,
  StyleProp,
} from 'react-native';
import { useThemedStyles } from '../../theme';

export interface ButtonProps {
  children?: React.ReactNode;
  title?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onPress?: () => void;
  leftIcon?: React.ReactElement<any> | string;
  rightIcon?: React.ReactElement<any> | string;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
  accessibilityLabel?: string;
}

// Touch targets: 44pt minimum on iOS, 48dp on Android. Every button size
// meets at least 44pt; md and above meet 48dp.
const sizeConfig = {
  sm: { height: 44, paddingHorizontal: 14, fontSize: 14, iconSize: 18, gap: 6 },
  md: { height: 48, paddingHorizontal: 16, fontSize: 15, iconSize: 20, gap: 8 },
  lg: { height: 54, paddingHorizontal: 20, fontSize: 16, iconSize: 22, gap: 8 },
  xl: { height: 58, paddingHorizontal: 24, fontSize: 17, iconSize: 24, gap: 10 },
} as const;

export const Button = ({
  children,
  title,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  loading = false,
  onPress,
  leftIcon,
  rightIcon,
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) => {
  const label = title ?? children ?? '';
  const config = sizeConfig[size];

  const themedStyles = useThemedStyles((theme) => ({
    base: {
      borderRadius: theme.borderRadius.md,
      height: config.height,
      paddingHorizontal: config.paddingHorizontal,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      flexDirection: 'row' as const,
      gap: config.gap,
    },
    primary: {
      backgroundColor: theme.colors.primary,
    },
    secondary: {
      backgroundColor: theme.colors.primaryLight,
    },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: theme.colors.primary,
    },
    ghost: {
      backgroundColor: 'transparent',
    },
    destructive: {
      backgroundColor: theme.colors.error,
    },
    primaryText: {
      color: theme.colors.textOnPrimary,
      fontWeight: '600' as const,
      fontSize: config.fontSize,
    },
    secondaryText: {
      color: theme.colors.primary,
      fontWeight: '600' as const,
      fontSize: config.fontSize,
    },
    outlineText: {
      color: theme.colors.primary,
      fontWeight: '600' as const,
      fontSize: config.fontSize,
    },
    ghostText: {
      color: theme.colors.primary,
      fontWeight: '600' as const,
      fontSize: config.fontSize,
    },
    destructiveText: {
      color: theme.colors.textOnPrimary,
      fontWeight: '600' as const,
      fontSize: config.fontSize,
    },
    disabled: {
      opacity: 0.5,
    },
    fullWidth: {
      width: '100%' as const,
    },
    icon: {
      color: theme.colors.textOnPrimary,
    },
    secondaryIcon: {
      color: theme.colors.primary,
    },
    loadingContainer: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: config.gap,
    },
  }));

  const variantStyles = {
    primary: themedStyles.primary,
    secondary: themedStyles.secondary,
    outline: themedStyles.outline,
    ghost: themedStyles.ghost,
    destructive: themedStyles.destructive,
  };

  const textStyles = {
    primary: themedStyles.primaryText,
    secondary: themedStyles.secondaryText,
    outline: themedStyles.outlineText,
    ghost: themedStyles.ghostText,
    destructive: themedStyles.destructiveText,
  };

  const iconStyles = {
    primary: { color: themedStyles.icon.color } as ViewStyle,
    secondary: { color: themedStyles.secondaryIcon.color } as ViewStyle,
    outline: { color: themedStyles.secondaryIcon.color } as ViewStyle,
    ghost: { color: themedStyles.secondaryIcon.color } as ViewStyle,
    destructive: { color: themedStyles.icon.color } as ViewStyle,
  };

  const baseStyle = [
    themedStyles.base,
    variantStyles[variant],
    fullWidth && themedStyles.fullWidth,
    disabled && themedStyles.disabled,
  ] as (ViewStyle | false | undefined)[];

  // Merge with user-provided style
  const finalStyle = [
    ...baseStyle,
    style,
  ].filter(Boolean);

  const handlePress = (e: GestureResponderEvent) => {
    if (!disabled && !loading && onPress) {
      onPress();
    }
  };

  const getIconStyle = (icon: React.ReactElement<any> | string | undefined, baseStyle: ViewStyle): ViewStyle[] => {
    if (!icon) {
      return [baseStyle];
    }
    if (typeof icon === 'string') {
      return [baseStyle];
    }
    // Assume it's a React element
    const iconStyleFromProps = icon.props?.style;
    const styles: ViewStyle[] = [baseStyle];
    if (iconStyleFromProps) {
      if (Array.isArray(iconStyleFromProps)) {
        styles.push(...iconStyleFromProps);
      } else {
        styles.push(iconStyleFromProps);
      }
    }
    return styles.filter(Boolean);
  };

  if (loading) {
    return (
      <Pressable
        style={finalStyle}
        disabled
        testID={testID}
        onPress={handlePress}
        accessibilityLabel={accessibilityLabel || (typeof label === 'string' ? label : undefined)}
        accessibilityRole="button"
        accessibilityState={{ disabled, busy: true }}
      >
        <View style={themedStyles.loadingContainer}>
          <ActivityIndicator
            size="small"
            color={variant === 'primary' || variant === 'destructive'
              ? themedStyles.primaryText.color
              : themedStyles.secondaryText.color}
          />
          <Text style={[textStyles[variant], { opacity: 0.7 }]}>{label}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      style={finalStyle}
      onPress={handlePress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={accessibilityLabel || (typeof label === 'string' ? label : undefined)}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      android_ripple={({
        color: variant === 'primary' || variant === 'destructive'
          ? '#FFFFFF40'
          : `${themedStyles.primaryText.color}40`,
      } as any)}
    >
      {leftIcon ? (
        isValidElement(leftIcon) ? (
          React.cloneElement(leftIcon as React.ReactElement<any>, {
            style: getIconStyle(leftIcon, iconStyles[variant]),
          })
        ) : (
          <Text style={getIconStyle(leftIcon, iconStyles[variant])}>
            {leftIcon}
          </Text>
        )
      ) : null}
      <Text style={textStyles[variant]}>{label}</Text>
      {rightIcon ? (
        isValidElement(rightIcon) ? (
          React.cloneElement(rightIcon as React.ReactElement<any>, {
            style: getIconStyle(rightIcon, iconStyles[variant]),
          })
        ) : (
          <Text style={getIconStyle(rightIcon, iconStyles[variant])}>
            {rightIcon}
          </Text>
        )
      ) : null}
    </Pressable>
  );
};

// Icon button for toolbar/icon-only actions
export interface IconButtonProps {
  icon: React.ReactElement<any> | string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
  accessibilityLabel?: string;
  badge?: number;
}

export const IconButton = ({
  icon,
  variant = 'ghost',
  size = 'md',
  onPress,
  disabled = false,
  loading = false,
  style,
  testID,
  accessibilityLabel,
  badge,
}: IconButtonProps) => {
  const config = sizeConfig[size];

  const themedStyles = useThemedStyles((theme) => ({
    base: {
      width: config.height,
      height: config.height,
      borderRadius: theme.borderRadius.full,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
    },
    primary: {
      backgroundColor: theme.colors.primary,
    },
    secondary: {
      backgroundColor: theme.colors.primaryLight,
    },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: theme.colors.primary,
    },
    ghost: {
      backgroundColor: 'transparent',
    },
    destructive: {
      backgroundColor: theme.colors.error,
    },
    disabled: {
      opacity: 0.5,
    },
    iconColor: {
      primary: theme.colors.textOnPrimary,
      secondary: theme.colors.primary,
      // Named "outlineColor" because "outline" is a reserved CSS shorthand
      // and React Native Web rejects it inside StyleSheet.create.
      outlineColor: theme.colors.primary,
      ghost: theme.colors.textPrimary,
      destructive: theme.colors.textOnPrimary,
    },
    badge: {
      position: 'absolute' as const,
      top: -2,
      right: -2,
      minWidth: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: theme.colors.error,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
      paddingHorizontal: 4,
    },
    badgeText: {
      color: theme.colors.textOnPrimary,
      fontSize: 10,
      fontWeight: '700' as const,
    },
  }));

  const baseStyle = [
    themedStyles.base,
    themedStyles[variant],
    disabled && themedStyles.disabled,
  ] as (ViewStyle | false | undefined)[];

  // Merge with user-provided style
  const finalStyle = [
    ...baseStyle,
    style,
  ].filter(Boolean);

  const iconColor = themedStyles.iconColor[variant === 'outline' ? 'outlineColor' : variant];

  const handlePress = () => {
    if (!disabled && !loading && onPress) {
      onPress();
    }
  };

  return (
    <Pressable
      style={finalStyle}
      onPress={handlePress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        isValidElement(icon) ? (
          React.cloneElement(icon as React.ReactElement<any>, {
            style: [
              { color: iconColor, fontSize: config.iconSize } as StyleProp<ViewStyle>,
              // Safely access icon.props.style if it exists
              typeof icon.props === 'object' && icon.props !== null && 'style' in icon.props
                ? (icon.props.style as StyleProp<ViewStyle>)
                : undefined,
            ].filter(Boolean),
          })
        ) : (
          <Text style={{ color: iconColor, fontSize: config.iconSize } as StyleProp<TextStyle>}>
            {icon}
          </Text>
        )
      )}
      {badge && badge > 0 && (
        <View style={themedStyles.badge}>
          <Text style={themedStyles.badgeText}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      )}
    </Pressable>
  );
};