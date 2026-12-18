// Entry screen: decides where the user goes after launch.
// - Not onboarded -> onboarding welcome
// - Onboarded     -> dashboard (guest or signed-in session)
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ONBOARDING_KEY = '@onboarding_complete';

export default function Index() {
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

  if (onboarded === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F8FA' }}>
        <ActivityIndicator size="large" color="#1976D2" />
      </View>
    );
  }

  return onboarded ? <Redirect href="/(tabs)/dashboard" /> : <Redirect href="/(onboarding)/welcome" />;
}
