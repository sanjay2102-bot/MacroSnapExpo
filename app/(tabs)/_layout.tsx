import React from 'react';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Platform } from 'react-native';
import { useThemedStyles, useThemeTokens } from '@/theme';

/**
 * Primary navigation: DASHBOARD | ADD FOOD.
 * Diary, Progress, Profile and Settings are stack screens reachable from the
 * Dashboard header and the Add Food tab.
 */
export default function TabsLayout() {
  const theme = useThemeTokens();
  const themedStyles = useThemedStyles((t) => ({
    tabBar: {
      height: Platform.OS === 'android' ? 64 : 62,
      paddingBottom: Platform.OS === 'android' ? 10 : 8,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: t.colors.borderLight,
      backgroundColor: t.colors.surface,
      elevation: 0,
      shadowOpacity: 0,
    },
    tabLabel: {
      fontSize: 11,
      fontWeight: '700' as const,
      marginTop: 2,
    },
  }));

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textTertiary,
        tabBarStyle: themedStyles.tabBar,
        tabBarLabelStyle: themedStyles.tabLabel,
        tabBarShowLabel: true,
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
      {/* Hide nested add-food routes from the tab bar */}
      <Tabs.Screen name="add-food/camera" options={{ href: null }} />
      <Tabs.Screen name="add-food/search-food" options={{ href: null }} />
      <Tabs.Screen name="add-food/manual-entry" options={{ href: null }} />
    </Tabs>
  );
}
