// ============================================================================
// ProgressBar Component
// Linear and circular progress indicators
// ============================================================================

import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useThemedStyles } from '@/theme';

export interface LinearProgressProps {
  progress: number; // 0-1
  height?: number;
  trackColor?: string;
  progressColor?: string;
  animated?: boolean;
  animationDuration?: number;
  showLabel?: boolean;
  label?: string;
  style?: ViewStyle;
  testID?: string;
}

export const LinearProgress = ({
  progress,
  height = 8,
  trackColor,
  progressColor,
  animated = true,
  animationDuration = 300,
  showLabel = false,
  label,
  style,
  testID,
}: LinearProgressProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    container: {
      overflow: 'hidden' as const,
      borderRadius: theme.borderRadius.full,
      height,
    },
    track: {
      height: '100%' as const,
      backgroundColor: trackColor || theme.colors.borderLight,
    },
    fill: {
      height: '100%' as const,
      borderRadius: theme.borderRadius.full,
      backgroundColor: progressColor || theme.colors.primary,
    },
    label: { color: theme.colors.textSecondary },
  }));

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const labelColor = progressColor || themedStyles.label.color;

  return (
    <View style={[themedStyles.container, style]} testID={testID}>
      <View style={themedStyles.track}>
        <View
          style={[
            themedStyles.fill,
            { width: `${clampedProgress * 100}%` },
          ] as ViewStyle[]}
        />
      </View>
      {showLabel && (
        <Text style={{ marginTop: 4, fontSize: 12, color: labelColor }}>
          {label || `${Math.round(clampedProgress * 100)}%`}
        </Text>
      )}
    </View>
  );
};

export interface CircularProgressProps {
  progress: number; // 0-1
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  progressColor?: string;
  backgroundColor?: string;
  children?: React.ReactNode;
  showPercentage?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export const CircularProgress = ({
  progress,
  size = 64,
  strokeWidth = 6,
  trackColor,
  progressColor,
  backgroundColor,
  children,
  showPercentage = false,
  style,
  testID,
}: CircularProgressProps) => {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDasharray = circumference;
  const strokeDashoffset = circumference * (1 - clampedProgress);

  const themedStyles = useThemedStyles((theme) => ({
    container: {
      width: size,
      height: size,
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
    },
    track: {
      stroke: trackColor || theme.colors.borderLight,
    },
    progress: {
      stroke: progressColor || theme.colors.primary,
      strokeDasharray,
      strokeDashoffset,
      strokeLinecap: 'round' as const,
      transition: 'stroke-dashoffset 300ms ease-out',
    },
  }));

  return (
    <View style={[themedStyles.container, style]} testID={testID}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          {...themedStyles.track}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          transform="rotate(-90)"
          {...themedStyles.progress}
        />
      </Svg>
      {children || (showPercentage && (
        <Text style={{ fontSize: size * 0.25, fontWeight: '700' }}>
          {Math.round(clampedProgress * 100)}%
        </Text>
      ))}
    </View>
  );
};

// Step progress indicator (for onboarding flows)
export interface StepProgressProps {
  currentStep: number;
  totalSteps: number;
  stepLabels?: string[];
  variant?: 'dots' | 'bars' | 'labels';
  style?: ViewStyle;
}

export const StepProgress = ({
  currentStep,
  totalSteps,
  stepLabels,
  variant = 'dots',
  style,
}: StepProgressProps) => {
  const themedStyles = useThemedStyles((theme) => ({
    container: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginHorizontal: 4,
    },
    dotActive: {
      backgroundColor: theme.colors.primary,
      width: 24,
    },
    dotInactive: {
      backgroundColor: theme.colors.borderMedium,
    },
    bar: {
      flex: 1,
      height: 4,
      borderRadius: 2,
      marginHorizontal: 4,
    },
    barActive: {
      backgroundColor: theme.colors.primary,
    },
    barInactive: {
      backgroundColor: theme.colors.borderMedium,
    },
    label: {
      fontSize: 12,
      textAlign: 'center',
    },
    labelActive: {
      color: theme.colors.primary,
      fontWeight: '600' as const,
    },
    labelInactive: {
      color: theme.colors.textTertiary,
    },
  }));

  const steps = Array.from({ length: totalSteps }, (_, i) => i + 1);

  if (variant === 'dots') {
    return (
      <View style={[themedStyles.container, style]}>
        {steps.map((step, index) => (
          <View
            key={index.toString()}
            style={[
              themedStyles.dot,
              step <= currentStep ? themedStyles.dotActive : themedStyles.dotInactive,
            ]}
          />
        ))}
      </View>
    );
  }

  if (variant === 'bars') {
    return (
      <View style={[themedStyles.container, style]}>
        {steps.map((step, index) => (
          <View
            key={index.toString()}
            style={[
              themedStyles.bar,
              step <= currentStep ? themedStyles.barActive : themedStyles.barInactive,
            ] as (ViewStyle | ViewStyle[])}
          />
        ))}
      </View>
    );
  }

  // Labels variant
  return (
    <View style={[themedStyles.container, { gap: 16 }, style]}>
      {steps.map((step, index) => (
        <View key={index.toString()} style={{ flex: 1 }}>
          <Text
            style={[
              themedStyles.label,
              step === currentStep ? themedStyles.labelActive : themedStyles.labelInactive,
            ] as (TextStyle | TextStyle[])}
          >
            {stepLabels?.[step - 1] || `Step ${step}`}
          </Text>
        </View>
      ))}
    </View>
  );
};