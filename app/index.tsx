// Entry screen: decides where the user goes after launch.
// - Not onboarded, no session -> onboarding welcome
// - Onboarded or signed in, with a session -> dashboard
// - Onboarded but signed out (for example after Sign Out) -> sign-in
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppContext } from '@/context/AppContext';

const ONBOARDING_KEY = '@onboarding_complete';

export default function Index() {
  const { state } = useAppContext();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    const safetyTimer = setTimeout(() => {
      if (alive && onboarded === null) setOnboarded(false);
    }, 5000);
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((value) => {
        if (alive) setOnboarded(value === 'true');
      })
      .catch(() => {
        if (alive) setOnboarded(false);
      });
    return () => {
      alive = false;
      clearTimeout(safetyTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (onboarded === null || state.isCheckingAuth) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F8FA' }}>
        <ActivityIndicator size="large" color="#1976D2" />
      </View>
    );
  }

  if (!onboarded) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  // No owner for local data means the user signed out. Never open the
  // dashboard without a session, because new entries could not be saved.
  if (!state.currentUser) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  return <Redirect href="/(tabs)/dashboard" />;
}
