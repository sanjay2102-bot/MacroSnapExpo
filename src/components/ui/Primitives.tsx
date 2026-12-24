// ============================================================================
// Design Primitives
// Reusable, opinionated layout building blocks shared across MacroSnap.
// These encode the app's composition rules so screens stay cohesive:
//   - ScreenHeader: title + optional subtitle + right accessory
//   - OptionCard:  icon-led tappable row (choosers, lists)
//   - EmptyState:  centered guidance with a single CTA
//   - StatCard:    compact metric tile
//   - SegmentedControl: in-page switching
//   - MacroPill:   colored macro tag
// ============================================================================

import React from 'react';
import { View, Text, Pressable, TouchableOpacity, ViewStyle, TextStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemedStyles, useThemeTokens } from '@/theme';

// ---------------------------------------------------------------------------
// ScreenHeader
// ---------------------------------------------------------------------------
export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  onBack?: () => void;
}

export const ScreenHeader = ({ title, subtitle, right, style, onBack }: ScreenHeaderProps) => {
  const s = useThemedStyles((t) => ({
    row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    title: { color: t.colors.textPrimary },
    subtitle: { color: t.colors.textSecondary, marginTop: 2 },
    textWrap: { flexShrink: 1, paddingRight: 12 },
    backButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -10,
      marginRight: 2,
      alignSelf: 'center',
    },
    backIcon: { color: t.colors.textPrimary },
  }));
  return (
    <View style={[{ marginBottom: 16 }, s.row, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
        {onBack && (
          <TouchableOpacity
            onPress={onBack}
            style={s.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={s.backIcon.color} style={s.backIcon} />
          </TouchableOpacity>
        )}
        <View style={s.textWrap}>
          <Text style={[{ fontFamily: 'System', fontSize: 22, fontWeight: '700', letterSpacing: -0.3 }, s.title] as TextStyle[]}>
            {title}
          </Text>
          {subtitle && <Text style={[{ fontSize: 13 }, s.subtitle] as TextStyle[]}>{subtitle}</Text>}
        </View>
      </View>
      {right}
    </View>
  );
};

// ---------------------------------------------------------------------------
// OptionCard
// ---------------------------------------------------------------------------
export interface OptionCardProps {
  icon: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  accentColor?: string;
  trailing?: React.ReactNode;
  testID?: string;
}

export const OptionCard = ({
  icon,
  title,
  subtitle,
  onPress,
  accentColor,
  trailing,
  testID,
}: OptionCardProps) => {
  const theme = useThemeTokens();
  const s = useThemedStyles((t) => ({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      padding: t.spacing[4],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    iconWrap: {
      width: 48,
      height: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: t.spacing[3],
    },
    body: { flex: 1, flexShrink: 1 },
    title: { color: t.colors.textPrimary, fontWeight: '600' as const, fontSize: 16 },
    subtitle: { color: t.colors.textSecondary, fontSize: 13, marginTop: 2 },
    chevron: { marginLeft: t.spacing[2] },
  }));
  const accent = accentColor || theme.colors.primary;
  const content = (
    <View style={s.card} testID={testID}>
      <View style={[s.iconWrap, { backgroundColor: `${accent}18` }]}>
        <MaterialCommunityIcons name={icon as any} size={24} color={accent} />
      </View>
      <View style={s.body}>
        <Text style={s.title}>{title}</Text>
        {subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
      </View>
      {trailing ?? <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.textTertiary} style={s.chevron} />}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} android_ripple={{ color: '#00000010' }} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
};

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------
export interface EmptyStateProps {
  icon: string;
  title: string;
  message?: string;
  action?: React.ReactNode;
}

export const EmptyState = ({ icon, title, message, action }: EmptyStateProps) => {
  const theme = useThemeTokens();
  const s = useThemedStyles((t) => ({
    wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 24 },
    iconWrap: {
      width: 72,
      height: 72,
      borderRadius: 24,
      backgroundColor: t.colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: t.spacing[4],
    },
    title: { color: t.colors.textPrimary, fontWeight: '700' as const, fontSize: 17, textAlign: 'center' },
    message: { color: t.colors.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
    action: { marginTop: t.spacing[4] },
  }));
  return (
    <View style={s.wrap}>
      <View style={s.iconWrap}>
        <MaterialCommunityIcons name={icon as any} size={32} color={theme.colors.primary} />
      </View>
      <Text style={s.title}>{title}</Text>
      {message && <Text style={s.message}>{message}</Text>}
      {action && <View style={s.action}>{action}</View>}
    </View>
  );
};

// ---------------------------------------------------------------------------
// StatCard
// ---------------------------------------------------------------------------
export interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  accentColor?: string;
}

export const StatCard = ({ label, value, unit, hint, accentColor }: StatCardProps) => {
  const theme = useThemeTokens();
  const s = useThemedStyles((t) => ({
    card: {
      flex: 1,
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      padding: t.spacing[3],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    label: { color: t.colors.textSecondary, fontSize: 12, fontWeight: '600' as const, textTransform: 'uppercase' as const, letterSpacing: 0.6 },
    valueRow: { flexDirection: 'row', alignItems: 'baseline' as const, marginTop: 6 },
    value: { color: t.colors.textPrimary, fontWeight: '700' as const, fontSize: 24, letterSpacing: -0.5 },
    unit: { color: t.colors.textTertiary, fontSize: 12, marginLeft: 4 },
    hint: { color: t.colors.textTertiary, fontSize: 11, marginTop: 4 },
  }));
  const accent = accentColor || theme.colors.textPrimary;
  return (
    <View style={s.card}>
      <Text style={[s.label, { color: accent }] as TextStyle[]}>{label}</Text>
      <View style={s.valueRow}>
        <Text style={s.value}>{value}</Text>
        {unit && <Text style={s.unit}>{unit}</Text>}
      </View>
      {hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
};

// ---------------------------------------------------------------------------
// SegmentedControl
// ---------------------------------------------------------------------------
export interface SegmentedOption<T extends string> {
  label: string;
  value: T;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle | ViewStyle[];
}

export function SegmentedControl<T extends string>({ options, value, onChange, style }: SegmentedControlProps<T>) {
  const s = useThemedStyles((t) => ({
    track: {
      flexDirection: 'row',
      backgroundColor: t.colors.surfaceHover,
      borderRadius: t.borderRadius.full,
      padding: 4,
    },
    segment: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: t.borderRadius.full,
    },
    active: { backgroundColor: t.colors.surface, ...t.shadows.xs },
    label: { fontSize: 13, fontWeight: '600' as const, color: t.colors.textSecondary },
    activeLabel: { color: t.colors.textPrimary },
  }));
  return (
    <View style={[s.track, style]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[s.segment, active && s.active]}
            android_ripple={{ color: '#00000010' }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[s.label, active && s.activeLabel] as TextStyle[]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// SelectCard — single-choice option with selected state (onboarding/settings)
// ---------------------------------------------------------------------------
export interface SelectCardProps {
  icon?: string;
  title: string;
  subtitle?: string;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
}

export const SelectCard = ({ icon, title, subtitle, selected, onPress, testID }: SelectCardProps) => {
  const theme = useThemeTokens();
  const s = useThemedStyles((t) => ({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      padding: t.spacing[4],
      borderWidth: 1.5,
      borderColor: t.colors.borderLight,
      gap: t.spacing[3],
    },
    selected: { borderColor: t.colors.primary, backgroundColor: t.colors.primaryLight },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: t.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, flexShrink: 1 },
    title: { color: t.colors.textPrimary, fontWeight: '600' as const, fontSize: 16 },
    subtitle: { color: t.colors.textSecondary, fontSize: 13, marginTop: 2 },
    check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primary },
  }));
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      android_ripple={{ color: '#00000010' }}
      style={({ pressed }) => [s.card, selected && s.selected, { opacity: pressed ? 0.85 : 1 }]}
    >
      {icon && (
        <View style={s.iconWrap}>
          <MaterialCommunityIcons name={icon as any} size={22} color={selected ? theme.colors.primary : theme.colors.textSecondary} />
        </View>
      )}
      <View style={s.body}>
        <Text style={s.title}>{title}</Text>
        {subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
      </View>
      {selected && (
        <View style={s.check}>
          <MaterialCommunityIcons name="check" size={16} color={theme.colors.textOnPrimary} />
        </View>
      )}
    </Pressable>
  );
};
export interface MacroPillProps {
  label: string;
  value: string | number;
  unit?: string;
  color: string;
  progress?: number;
}

export const MacroPill = ({ label, value, unit, color, progress }: MacroPillProps) => {
  const s = useThemedStyles((t) => ({
    pill: {
      flex: 1,
      minWidth: 0,
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.lg,
      padding: t.spacing[3],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    dot: { width: 8, height: 8, borderRadius: 4 },
    label: { color: t.colors.textSecondary, fontSize: 12, fontWeight: '700' as const, textTransform: 'uppercase' as const, letterSpacing: 0.4 },
    value: { color: t.colors.textPrimary, fontSize: 18, fontWeight: '800' as const, letterSpacing: -0.3, marginTop: 2 },
    unit: { color: t.colors.textTertiary, fontSize: 11, marginLeft: 2 },
    bar: { height: 6, borderRadius: 3, backgroundColor: t.colors.borderLight, marginTop: 8, overflow: 'hidden' as const },
    fill: { height: '100%' as const, borderRadius: 3 },
  }));
  const clampedProgress = Math.max(0, Math.min(1, progress ?? 0));
  return (
    <View style={s.pill}>
      <View style={s.header}>
        <View style={[s.dot, { backgroundColor: color }]} />
        <Text style={s.label}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
        <Text style={s.value}>{value}</Text>
        {unit && <Text style={s.unit}>{unit}</Text>}
      </View>
      {typeof progress === 'number' && (
        <View style={s.bar}>
          <View style={[s.fill, { backgroundColor: color, width: `${clampedProgress * 100}%` }]} />
        </View>
      )}
    </View>
  );
};
