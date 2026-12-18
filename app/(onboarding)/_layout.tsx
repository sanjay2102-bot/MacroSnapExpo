import { Stack } from 'expo-router';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="welcome" options={{ title: 'Welcome' }} />
      <Stack.Screen name="age" options={{ title: 'Your Age' }} />
      <Stack.Screen name="sex" options={{ title: 'Your Sex' }} />
      <Stack.Screen name="height-weight" options={{ title: 'Height & Weight' }} />
      <Stack.Screen name="activity" options={{ title: 'Activity Level' }} />
      <Stack.Screen name="goal" options={{ title: 'Your Goal' }} />
      <Stack.Screen name="completed" options={{ title: 'Getting Started' }} />
    </Stack>
  );
}