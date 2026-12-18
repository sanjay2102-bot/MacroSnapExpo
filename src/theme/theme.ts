// ============================================================================
// MacroSnap Design System
// A unified theme for a premium nutrition tracking app
// ============================================================================

// ---------------------------------------------------------------------------
// Color System
// ---------------------------------------------------------------------------
// Primary brand color - a modern, trustworthy blue
export const Colors = {
  // Brand
  primary: '#1976D2',
  primaryLight: '#E3F2FD',
  primaryDark: '#1565C0',

  // Semantic
  success: '#2E7D32',
  successLight: '#E8F5E9',
  warning: '#F57F17',
  warningLight: '#FFF8E1',
  error: '#C62828',
  errorLight: '#FFEBEE',
  danger: '#C62828',
  white: '#FFFFFF',

  // Neutral - Light Mode
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceHover: '#F0F2F5',

  // Text - Light Mode
  textPrimary: '#1A1A2E',
  textSecondary: '#6B7280',
  textTertiary: '#9CA3AF',
  textInverse: '#FFFFFF',
  textOnPrimary: '#FFFFFF',

  // Borders - Light Mode
  borderLight: '#E5E7EB',
  borderMedium: '#D1D5DB',
  borderFocus: '#1976D2',

  // Status
  online: '#10B981',
  offline: '#9CA3AF',

  // Meal type colors (subtle)
  breakfast: '#F59E0B',
  lunch: '#1976D2',
  dinner: '#7C3AED',
  snack: '#EC4899',

  // Macro colors
  protein: '#E53935',
  carbs: '#EF6C00',
  fat: '#FDD835',

  // Shadows
  shadowLight: 'rgba(0, 0, 0, 0.06)',
  shadowMedium: 'rgba(0, 0, 0, 0.10)',
  shadowStrong: 'rgba(0, 0, 0, 0.15)',
} as const;

// Dark Mode Colors
export const DarkColors = {
  // Brand (same)
  primary: '#42A5F5',
  primaryLight: '#1A237E',
  primaryDark: '#1E88E5',

  // Semantic
  success: '#4CAF50',
  successLight: '#1B5E20',
  warning: '#FFB300',
  warningLight: '#FF6F00',
  error: '#EF5350',
  errorLight: '#B71C1C',
  danger: '#EF5350',
  white: '#FFFFFF',

  // Neutral - Dark Mode
  background: '#0D1117',
  surface: '#161B22',
  surfaceElevated: '#21262D',
  surfaceHover: '#2F363D',

  // Text - Dark Mode
  textPrimary: '#F0F6FC',
  textSecondary: '#8B949E',
  textTertiary: '#6E7681',
  textInverse: '#0D1117',
  textOnPrimary: '#0D1117',

  // Borders - Dark Mode
  borderLight: '#30363D',
  borderMedium: '#484F58',
  borderFocus: '#42A5F5',

  // Status
  online: '#3FB950',
  offline: '#8B949E',

  // Meal type colors
  breakfast: '#FBBF24',
  lunch: '#60A5FA',
  dinner: '#A78BFA',
  snack: '#F472B6',

  // Macro colors (same)
  protein: '#EF5350',
  carbs: '#FFB74D',
  fat: '#FFF176',

  // Shadows
  shadowLight: 'rgba(0, 0, 0, 0.2)',
  shadowMedium: 'rgba(0, 0, 0, 0.3)',
  shadowStrong: 'rgba(0, 0, 0, 0.4)',
} as const;

// ---------------------------------------------------------------------------
// Spacing System (4pt base unit)
// ---------------------------------------------------------------------------
export const Spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
  24: 96,
} as const;

// ---------------------------------------------------------------------------
// Typography Scale
// ---------------------------------------------------------------------------
export const Typography = {
  // Display
  displayLarge: {
    fontSize: 57,
    fontWeight: '700' as const,
    lineHeight: 64,
    letterSpacing: -0.25,
  },
  displayMedium: {
    fontSize: 45,
    fontWeight: '700' as const,
    lineHeight: 52,
    letterSpacing: 0,
  },
  displaySmall: {
    fontSize: 36,
    fontWeight: '700' as const,
    lineHeight: 44,
    letterSpacing: 0,
  },

  // Headline
  headlineLarge: {
    fontSize: 32,
    fontWeight: '700' as const,
    lineHeight: 40,
    letterSpacing: 0,
  },
  headlineMedium: {
    fontSize: 28,
    fontWeight: '600' as const,
    lineHeight: 36,
    letterSpacing: 0,
  },
  headlineSmall: {
    fontSize: 24,
    fontWeight: '600' as const,
    lineHeight: 32,
    letterSpacing: 0,
  },

  // Title
  titleLarge: {
    fontSize: 22,
    fontWeight: '600' as const,
    lineHeight: 28,
    letterSpacing: 0,
  },
  titleMedium: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 24,
    letterSpacing: 0.15,
  },
  titleSmall: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: 20,
    letterSpacing: 0.1,
  },

  // Body
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 24,
    letterSpacing: 0.5,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 20,
    letterSpacing: 0.25,
  },
  bodySmall: {
    fontSize: 12,
    fontWeight: '400' as const,
    lineHeight: 16,
    letterSpacing: 0.4,
  },

  // Label
  labelLarge: {
    fontSize: 14,
    fontWeight: '500' as const,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  labelMedium: {
    fontSize: 12,
    fontWeight: '500' as const,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
  labelSmall: {
    fontSize: 11,
    fontWeight: '500' as const,
    lineHeight: 16,
    letterSpacing: 0.5,
  },

  // Caption
  caption: {
    fontSize: 10,
    fontWeight: '400' as const,
    lineHeight: 12,
    letterSpacing: 0.5,
  },

  // Numeric (for numbers that need alignment)
  numericLarge: {
    fontSize: 48,
    fontWeight: '700' as const,
    lineHeight: 56,
    letterSpacing: -0.5,
  },
  numericMedium: {
    fontSize: 32,
    fontWeight: '700' as const,
    lineHeight: 40,
    letterSpacing: -0.25,
  },
  numericSmall: {
    fontSize: 24,
    fontWeight: '600' as const,
    lineHeight: 32,
  },
} as const;

// ---------------------------------------------------------------------------
// Border Radius
// ---------------------------------------------------------------------------
export const BorderRadius = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  full: 9999,
} as const;

// ---------------------------------------------------------------------------
// Shadows (iOS-style elevation)
// ---------------------------------------------------------------------------
export const Shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  xs: {
    shadowColor: Colors.shadowLight,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: Colors.shadowLight,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: Colors.shadowMedium,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: Colors.shadowStrong,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 8,
  },
  xl: {
    shadowColor: Colors.shadowStrong,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 1,
    shadowRadius: 32,
    elevation: 16,
  },
} as const;

// ---------------------------------------------------------------------------
// Animation Durations
// ---------------------------------------------------------------------------
export const Animation = {
  fast: 150,
  normal: 250,
  slow: 350,
  spring: {
    damping: 15,
    stiffness: 150,
    mass: 1,
  },
} as const;

// ---------------------------------------------------------------------------
// Layout Constants
// ---------------------------------------------------------------------------
export const Layout = {
  // Standard screen padding
  screenPadding: Spacing[4],
  screenPaddingHorizontal: Spacing[4],
  screenPaddingVertical: Spacing[4],

  // Card padding
  cardPadding: Spacing[4],
  cardPaddingCompact: Spacing[3],

  // Section spacing
  sectionSpacing: Spacing[6],
  sectionSpacingCompact: Spacing[4],

  // Item spacing
  itemSpacing: Spacing[3],
  itemSpacingCompact: Spacing[2],

  // Button heights
  buttonHeight: 48,
  buttonHeightLarge: 56,
  buttonHeightSmall: 40,

  // Input heights
  inputHeight: 48,
  inputHeightSmall: 40,

  // Tab bar
  tabBarHeight: 83, // including safe area
  tabBarHeightCompact: 49,

  // Max content width (for tablets)
  maxContentWidth: 600,

  // Breakpoints
  breakpointMobile: 480,
  breakpointTablet: 768,
} as const;

// ---------------------------------------------------------------------------
// Z-Index Scale
// ---------------------------------------------------------------------------
export const ZIndex = {
  base: 0,
  dropdown: 100,
  sticky: 200,
  modal: 300,
  popover: 400,
  toast: 500,
  tooltip: 600,
} as const;

// ---------------------------------------------------------------------------
// Icon Sizes
// ---------------------------------------------------------------------------
export const IconSize = {
  xs: 16,
  sm: 20,
  md: 24,
  lg: 28,
  xl: 32,
  xxl: 40,
} as const;

// ---------------------------------------------------------------------------
// Touch Target Minimum
// ---------------------------------------------------------------------------
export const TouchTarget = {
  minimum: 44,
  comfortable: 48,
} as const;

// ---------------------------------------------------------------------------
// Complete Theme Type
// ---------------------------------------------------------------------------
export type ThemeMode = 'light' | 'dark';

export interface Theme {
  colors: typeof Colors | typeof DarkColors;
  spacing: typeof Spacing;
  typography: typeof Typography;
  borderRadius: typeof BorderRadius;
  shadows: typeof Shadows;
  animation: typeof Animation;
  layout: typeof Layout;
  zIndex: typeof ZIndex;
  iconSize: typeof IconSize;
  touchTarget: typeof TouchTarget;
  mode: ThemeMode;
}

// Helper to create theme
export const createTheme = (mode: ThemeMode): Theme => ({
  colors: mode === 'dark' ? DarkColors : Colors,
  spacing: Spacing,
  typography: Typography,
  borderRadius: BorderRadius,
  shadows: Shadows,
  animation: Animation,
  layout: Layout,
  zIndex: ZIndex,
  iconSize: IconSize,
  touchTarget: TouchTarget,
  mode,
});

// Default theme
export const theme = createTheme('light');
export const darkTheme = createTheme('dark');

// Export all tokens as a single namespace for convenience
export const tokens = {
  colors: Colors,
  darkColors: DarkColors,
  spacing: Spacing,
  typography: Typography,
  borderRadius: BorderRadius,
  shadows: Shadows,
  animation: Animation,
  layout: Layout,
  zIndex: ZIndex,
  iconSize: IconSize,
  touchTarget: TouchTarget,
};

// Type exports
export type ColorToken = keyof typeof Colors;
export type SpacingToken = keyof typeof Spacing;
export type TypographyToken = keyof typeof Typography;
export type BorderRadiusToken = keyof typeof BorderRadius;
export type ShadowToken = keyof typeof Shadows;