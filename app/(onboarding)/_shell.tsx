import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { StepProgress } from '@/components/ui/ProgressBar';
import { Button } from '@/components/ui/Button';

interface ShellProps {
  step: number;
  totalSteps?: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  onBack?: () => void;
}

export const OnboardingShell = ({
  step,
  totalSteps = 6,
  title,
  subtitle,
  children,
  onNext,
  nextLabel = 'Next',
  nextDisabled = false,
  onBack,
}: ShellProps) => {
  const theme = useTheme();
  const themedStyles = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    progressWrap: { paddingHorizontal: t.layout.screenPaddingHorizontal, paddingTop: t.spacing[4] },
    body: {
      flex: 1,
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingVertical: t.spacing[5],
    },
    title: { ...t.typography.headlineMedium, color: t.colors.textPrimary, marginTop: t.spacing[3] },
    subtitle: { ...t.typography.bodyMedium, color: t.colors.textSecondary, marginTop: t.spacing[2], marginBottom: t.spacing[4] },
    footer: {
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingVertical: t.spacing[4],
      borderTopWidth: 1,
      borderTopColor: t.colors.borderLight,
      backgroundColor: t.colors.surface,
    },
  }));

  return (
    <SafeAreaView style={themedStyles.container}>
      <View style={themedStyles.progressWrap}>
        <StepProgress currentStep={step} totalSteps={totalSteps} variant="bars" />
      </View>

      <View style={themedStyles.body}>
        {onBack && (
          <TouchableOpacity onPress={onBack} hitSlop={12} style={{ marginBottom: 8, width: 32 }}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        )}
        <Text style={themedStyles.title}>{title}</Text>
        {subtitle && <Text style={themedStyles.subtitle}>{subtitle}</Text>}
        {children}
      </View>

      {onNext && (
        <View style={themedStyles.footer}>
          <Button variant="primary" onPress={onNext} disabled={nextDisabled} fullWidth>
            {nextLabel}
          </Button>
        </View>
      )}
    </SafeAreaView>
  );
};

export default OnboardingShell;

const styles = StyleSheet.create({});
