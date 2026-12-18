import { useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { OnboardingShell } from './_shell';
import { Input } from '@/components/ui/Input';

export default function AgeScreen() {
  const router = useRouter();
  const { state, setUserProfile } = useAppContext();
  const [age, setAge] = useState<string>((state.userProfile?.age ?? '').toString());

  const handleNext = () => {
    const ageNum = parseInt(age, 10);
    if (isNaN(ageNum) || ageNum < 1 || ageNum > 120) {
      Alert.alert('Invalid age', 'Please enter a valid age between 1 and 120.');
      return;
    }
    setUserProfile({ ...state.userProfile, age: ageNum });
    router.push('/(onboarding)/sex');
  };

  return (
    <OnboardingShell
      step={1}
      title="What's your age?"
      subtitle="This helps us calculate your calorie needs"
      onNext={handleNext}
      onBack={() => router.back()}
    >
      <Input
        label="Age"
        placeholder="e.g. 30"
        keyboardType="number-pad"
        value={age}
        onChangeText={setAge}
        variant="outlined"
        returnKeyType="done"
        onSubmitEditing={handleNext}
      />
    </OnboardingShell>
  );
}
