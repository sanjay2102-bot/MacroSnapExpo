// ============================================================================
// Theme Provider
// Provides theme context to the entire app with dark mode support
// ============================================================================

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { Appearance, ColorSchemeName, StyleSheet } from 'react-native';
import { Theme, createTheme, ThemeMode } from './theme';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_STORAGE_KEY = '@theme_mode';

interface ThemeContextType {
  theme: Theme;
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [mode, setMode] = useState<ThemeMode>('light');

  // Initialize theme from storage or system preference
  useEffect(() => {
    const initTheme = async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (stored) {
          setMode(stored as ThemeMode);
        } else {
          // Default to system preference only on first load
          const systemMode = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
          setMode(systemMode);
        }
      } catch (e) {
        console.warn('Failed to load theme preference', e);
        // Fall back to light mode on error
        setMode('light');
      }
    };
    initTheme();
  }, []);

  // Listen for system theme changes (only if user hasn't set explicit preference)
  useEffect(() => {
    // Only set up listener once, and only if no explicit preference stored
    let isFirstCheck = true;
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      // Only auto-switch on first check if no explicit preference
      if (isFirstCheck) {
        isFirstCheck = false;
        try {
          AsyncStorage.getItem(THEME_STORAGE_KEY).then((stored) => {
            // If user has explicitly set a preference, never auto-switch
            // If no preference stored, auto-switch based on system theme
            if (!stored) {
              setMode(colorScheme === 'dark' ? 'dark' : 'light');
            }
          });
        } catch (e) {
          // Ignore AsyncStorage errors
        }
      }
    });

    return () => {
      subscription?.remove();
    };
  }, []); // Note: we removed isLoaded as a dependency because we don't have it anymore

  // Save an explicit choice so it survives an app restart.
  const updateMode = useCallback((next: ThemeMode) => {
    setMode(next);
    AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch((e) => {
      console.warn('Failed to save theme preference', e);
    });
  }, []);

  // Stable toggleMode that always toggles from current state
  const toggleMode = useCallback(() => {
    updateMode(mode === 'light' ? 'dark' : 'light');
  }, [mode, updateMode]);

  const theme = useMemo(() => createTheme(mode), [mode]);

  return (
    <ThemeContext.Provider value={{ theme, mode, isDark: mode === 'dark', setMode: updateMode, toggleMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

// Hook for just the theme object (most common use case)
export const useThemeTokens = (): Theme => {
  const { theme } = useTheme();
  return theme;
};

// Hook for just the color scheme
export const useColorScheme = (): ThemeMode => {
  const { mode } = useTheme();
  return mode;
};

// StyleSheet factory that automatically uses theme colors
// Usage: const styles = createThemedStyles(theme => ({ container: { backgroundColor: theme.colors.background } }))
type ThemedStyle = Record<string, unknown>;

export const createThemedStyles = <T extends ThemedStyle>(
  styleFactory: (theme: Theme) => T
): ((theme: Theme) => T) => {
  return styleFactory;
};

// Helper to create hook-based themed styles
// Usage: const styles = useThemedStyles(theme => ({ container: { backgroundColor: theme.colors.background } }))
// Returns `any` deliberately: style objects mix RN style props (which need
// `as const` on literals) with raw theme tokens (colors, spacings), and the
// consumers pass results straight into `style` props. Typing this strictly
// would force `as const` on every literal across the app.
export const useThemedStyles = (
  styleFactory: (theme: Theme) => { [key: string]: any }
): any => {
  const { theme } = useTheme();
  return useMemo(() => StyleSheet.create(styleFactory(theme) as any), [theme]);
};