import { useState } from 'react';
import { View, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { OnboardingShell } from './_shell';
import { Input } from '@/components/ui/Input';

export default function HeightWeightScreen() {
  const router = useRouter();
  const { state, setUserProfile } = useAppContext();
  const [height, setHeight] = useState<string>((state.userProfile?.height ?? '').toString());
  const [weight, setWeight] = useState<string>((state.userProfile?.weight ?? '').toString());

  const handleNext = () => {
    const heightNum = parseFloat(height);
    const weightNum = parseFloat(weight);

    if (isNaN(heightNum) || heightNum < 50 || heightNum > 300) {
      Alert.alert('Invalid height', 'Please enter a valid height between 50 and 300 cm.');
      return;
    }
    if (isNaN(weightNum) || weightNum < 20 || weightNum > 500) {
      Alert.alert('Invalid weight', 'Please enter a valid weight between 20 and 500 kg.');
      return;
    }
    setUserProfile({ ...state.userProfile, height: heightNum, weight: weightNum });
    router.push('/(onboarding)/activity');
  };

  return (
    <OnboardingShell
      step={3}
      title="Your height & weight"
      subtitle="Used to estimate your baseline calorie needs"
      onNext={handleNext}
      onBack={() => router.back()}
    >
      <View style={{ gap: 16 }}>
        <Input label="Height (cm)" placeholder="e.g. 170" keyboardType="numeric" value={height} onChangeText={setHeight} variant="outlined" returnKeyType="next" />
        <Input label="Weight (kg)" placeholder="e.g. 70" keyboardType="numeric" value={weight} onChangeText={setWeight} variant="outlined" returnKeyType="done" onSubmitEditing={handleNext} />
      </View>
    </OnboardingShell>
  );
}
