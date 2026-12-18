import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppContext } from '@/context/AppContext';
import { ActivityLevel } from '@/models';
import { OnboardingShell } from './_shell';
import { SelectCard } from '@/components/ui/Primitives';

const ACTIVITIES: { label: string; value: ActivityLevel; desc: string; icon: string }[] = [
  { label: 'Sedentary', value: ActivityLevel.SEDENTARY, desc: 'Little or no exercise', icon: 'sofa' },
  { label: 'Lightly Active', value: ActivityLevel.LIGHT, desc: 'Light exercise 1-3 days/week', icon: 'walk' },
  { label: 'Moderately Active', value: ActivityLevel.MODERATE, desc: 'Moderate exercise 3-5 days/week', icon: 'run' },
  { label: 'Very Active', value: ActivityLevel.ACTIVE, desc: 'Hard exercise 6-7 days/week', icon: 'bike' },
  { label: 'Extra Active', value: ActivityLevel.VERY_ACTIVE, desc: 'Very hard exercise & physical job', icon: 'dumbbell' },
];

export default function ActivityScreen() {
  const router = useRouter();
  const { state, setUserProfile } = useAppContext();
  const current = state.userProfile?.activityLevel;

  const handleNext = () => {
    if (!current) return;
    router.push('/(onboarding)/goal');
  };

  return (
    <OnboardingShell
      step={4}
      title="How active are you?"
      subtitle="Select your typical activity level"
      onNext={current ? handleNext : undefined}
      nextDisabled={!current}
      onBack={() => router.back()}
    >
      <View style={{ gap: 12 }}>
        {ACTIVITIES.map((a) => (
          <SelectCard
            key={a.value}
            icon={a.icon}
            title={a.label}
            subtitle={a.desc}
            selected={current === a.value}
            onPress={() => setUserProfile({ ...state.userProfile, activityLevel: a.value })}
            testID={`activity-${a.value}`}
          />
        ))}
      </View>
    </OnboardingShell>
  );
}
