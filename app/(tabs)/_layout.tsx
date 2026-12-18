import React from 'react';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemedStyles, useThemeTokens } from '@/theme';

/**
 * Primary navigation: DASHBOARD | ADD FOOD.
 * Diary, Progress, Profile and Settings are stack screens reachable from the
 * Dashboard header and the Add Food tab.
 */
export default function TabsLayout() {
  const theme = useThemeTokens();
  const insets = useSafeAreaInsets();
  const themedStyles = useThemedStyles((t) => ({
    tabBar: {
      // 56dp content area + the device's bottom safe area (home indicator
      // or Android gesture bar). Avoids labels sitting on the system bar.
      height: 58 + insets.bottom,
      paddingBottom: Math.max(insets.bottom, 6),
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: t.colors.borderLight,
      backgroundColor: t.colors.surface,
      elevation: 0,
      shadowOpacity: 0,
    },
    tabLabel: {
      fontSize: 12,
      fontWeight: '700' as const,
      marginTop: 2,
    },
  }));

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: themedStyles.tabBar,
        tabBarLabelStyle: themedStyles.tabLabel,
        tabBarShowLabel: true,
        tabBarHideOnKeyboard: true,
        tabBarItemStyle: { minHeight: 48 },
      }}
    >
      <Tabs.Screen
        name="dashboard/index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <MaterialCommunityIcons name={focused ? 'home' : 'home-outline'} size={24} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="add-food/index"
        options={{
          title: 'Add Food',
          tabBarIcon: ({ focused }) => (
            <MaterialCommunityIcons
              name="plus-circle"
              size={28}
              color={focused ? theme.colors.primary : theme.colors.textTertiary}
            />
          ),
        }}
      />
      {/* Nested Add Food screens are full-screen routes with their own Back button */}
      <Tabs.Screen name="add-food/camera" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="add-food/search-food" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="add-food/manual-entry" options={{ href: null, tabBarStyle: { display: 'none' } }} />
    </Tabs>
  );
}
