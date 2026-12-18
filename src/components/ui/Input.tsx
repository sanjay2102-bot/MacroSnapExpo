// ============================================================================
// Input Component
// Polished text input with label, error, and helper text
// ============================================================================

import React, { forwardRef, useImperativeHandle } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
} from 'react-native';
import { useThemedStyles } from '@/theme';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  placeholder?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  variant?: 'outlined' | 'filled' | 'ghost';
  fullWidth?: boolean;
  style?: ViewStyle | ViewStyle[];
  inputStyle?: TextStyle | TextStyle[];
  testID?: string;
}

export interface InputRef {
  focus: () => void;
  blur: () => void;
  clear: () => void;
}

export const Input = forwardRef<InputRef, InputProps>(
  ({
    label,
    placeholder,
    error,
    helperText,
    leftIcon,
    rightIcon,
    variant = 'outlined',
    fullWidth = true,
    style,
    inputStyle,
    testID,
    ...props
  }, ref) => {
    const themedStyles = useThemedStyles((theme) => ({
      container: {
        width: fullWidth ? '100%' as const : undefined,
      },
      label: {
        fontSize: 14,
        fontWeight: '500' as const,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing[1],
      },
      inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: theme.borderRadius.md,
      },
      outlined: {
        backgroundColor: theme.colors.surface,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
      },
      outlinedFocused: {
        borderColor: theme.colors.primary,
      },
      outlinedError: {
        borderColor: theme.colors.error,
      },
      filled: {
        backgroundColor: theme.colors.background,
        borderWidth: 1.5,
        borderColor: 'transparent',
      },
      filledFocused: {
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.primary,
      },
      filledError: {
        borderColor: theme.colors.error,
      },
      ghost: {
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderColor: 'transparent',
        borderBottomWidth: 1.5,
        borderBottomColor: theme.colors.borderLight,
        borderRadius: 0,
      },
      ghostFocused: {
        borderBottomColor: theme.colors.primary,
      },
      ghostError: {
        borderBottomColor: theme.colors.error,
      },
      input: {
        flex: 1,
        fontSize: 16,
        color: theme.colors.textPrimary,
        minHeight: 48,
        paddingVertical: 12,
        paddingHorizontal: 16,
        placeholderTextColor: theme.colors.textTertiary,
      },
      icon: {
        color: theme.colors.textTertiary,
        marginHorizontal: 8,
      },
      iconFocused: {
        color: theme.colors.primary,
      },
      errorText: {
        fontSize: 12,
        color: theme.colors.error,
        marginTop: theme.spacing[1],
      } as TextStyle,
      helperText: {
        fontSize: 12,
        color: theme.colors.textTertiary,
        marginTop: theme.spacing[1],
      } as TextStyle,
    }));

    const [focused, setFocused] = React.useState(false);
    const hasError = !!error;

    const wrapperStyle = [
      themedStyles.inputWrapper,
      themedStyles[variant],
      focused && themedStyles[`${variant}Focused`],
      hasError && themedStyles[`${variant}Error`],
      style,
    ].filter(Boolean) as (ViewStyle | ViewStyle[])[];

    const iconStyle = [
      themedStyles.icon,
      focused && !hasError && themedStyles.iconFocused,
      hasError && !focused && { color: themedStyles.errorText.color },
    ].filter(Boolean) as ViewStyle[];

    const getIconColor = () => {
      if (focused && !hasError) {
        return themedStyles.iconFocused.color;
      }
      if (hasError && !focused) {
        return themedStyles.errorText.color;
      }
      return themedStyles.icon.color;
    };

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
      blur: () => inputRef.current?.blur(),
      clear: () => inputRef.current?.clear(),
    }));

    const inputRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);

    const finalInputStyle = [
      themedStyles.input,
      ...(inputStyle ? (Array.isArray(inputStyle) ? inputStyle : [inputStyle]) : []),
    ].filter(Boolean) as (TextStyle | TextStyle[])[];

    return (
      <View style={[themedStyles.container, style]} testID={testID}>
        {label && <Text style={themedStyles.label}>{label}</Text>}
        <View style={wrapperStyle}>
          {leftIcon && (
            <View style={iconStyle}>
              {typeof leftIcon === 'object' && leftIcon !== null && 'props' in leftIcon ? (
                React.cloneElement(leftIcon as React.ReactElement<{ color?: string }>, {
                  color: ((iconStyle[iconStyle.length - 1] as { color?: string })?.color || themedStyles.icon.color),
                })
              ) : leftIcon}
            </View>
          )}
          <TextInput
            ref={inputRef}
            placeholder={placeholder}
            placeholderTextColor={themedStyles.input.placeholderTextColor}
            style={finalInputStyle}
            onFocus={(e) => {
              setFocused(true);
              props.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              props.onBlur?.(e);
            }}
            {...props}
          />
          {rightIcon && (
            <View style={iconStyle}>
              {typeof rightIcon === 'object' && rightIcon !== null && 'props' in rightIcon ? (
                React.cloneElement(rightIcon as React.ReactElement<{ color?: string }>, {
                  color: ((iconStyle[iconStyle.length - 1] as { color?: string })?.color || themedStyles.icon.color),
                })
              ) : rightIcon}
            </View>
          )}
        </View>
        {hasError ? (
          <Text style={themedStyles.errorText}>{error}</Text>
        ) : helperText ? (
          <Text style={themedStyles.helperText}>{helperText}</Text>
        ) : null}
      </View>
    );
  }
);

Input.displayName = 'Input';

// TextArea variant
export interface TextAreaProps extends InputProps {
  numberOfLines?: number;
}

export const TextArea = forwardRef<InputRef, TextAreaProps>(
  ({ numberOfLines = 4, placeholder, style, inputStyle, ...props }, ref) => {
    const themedStyles = useThemedStyles((theme) => ({
      input: {
        minHeight: 100,
        paddingTop: 14,
        paddingBottom: 14,
        textAlignVertical: 'top' as const,
      },
    }));

    let finalInputStyle: TextStyle | TextStyle[] | undefined = themedStyles.input;
    if (inputStyle) {
      if (Array.isArray(inputStyle)) {
        finalInputStyle = [themedStyles.input, ...inputStyle];
      } else {
        finalInputStyle = [themedStyles.input, inputStyle];
      }
    }

    return (
      <Input
        ref={ref}
        placeholder={placeholder}
        style={style}
        inputStyle={finalInputStyle}
        multiline
        numberOfLines={numberOfLines}
        {...props}
      />
    );
  }
);

TextArea.displayName = 'TextArea';