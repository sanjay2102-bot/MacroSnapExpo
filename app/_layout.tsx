// =============================================================================
// Root layout – providers only. The <Stack /> auto-discovers the file-based
// routes (app/index.tsx, app/(onboarding)/_layout.tsx, app/(tabs)/_layout.tsx).
// We deliberately do NOT also declare `<Stack.Screen name="index" />` etc. as
// children – doing so creates a second mount of those routes on top of the
// file-based route, which produces flicker and (in some cases) a stuck
// spinner on the very first render. See app/index.tsx for the redirect logic.
// =============================================================================

import { Stack } from 'expo-router';

import { AppProvider } from '@/context/AppContext';
import { ThemeProvider } from '@/theme/ThemeProvider';

export default function RootLayout() {
  return (
    <AppProvider>
      <ThemeProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </ThemeProvider>
    </AppProvider>
  );
}
