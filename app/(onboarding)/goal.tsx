import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppContext } from '@/context/AppContext';
import { GoalType } from '@/models';
import { OnboardingShell } from './_shell';
import { SelectCard } from '@/components/ui/Primitives';

const GOALS: { label: string; value: GoalType; desc: string; icon: string }[] = [
  { label: 'Maintain Weight', value: GoalType.MAINTAIN, desc: 'Keep your current weight', icon: 'scale-balance' },
  { label: 'Lose Weight', value: GoalType.LOSE, desc: 'Shed fat with a calorie deficit', icon: 'trending-down' },
  { label: 'Gain Weight', value: GoalType.GAIN, desc: 'Build mass with a calorie surplus', icon: 'trending-up' },
];

export default function GoalScreen() {
  const router = useRouter();
  const { state, setUserProfile } = useAppContext();
  const current = state.userProfile?.goal;

  return (
    <OnboardingShell
      step={5}
      title="What's your goal?"
      subtitle="Choose what you want to achieve"
      onNext={current ? () => router.push('/(onboarding)/completed') : undefined}
      nextDisabled={!current}
      onBack={() => router.back()}
    >
      <View style={{ gap: 12 }}>
        {GOALS.map((g) => (
          <SelectCard
            key={g.value}
            icon={g.icon}
            title={g.label}
            subtitle={g.desc}
            selected={current === g.value}
            onPress={() => setUserProfile({ ...state.userProfile, goal: g.value })}
            testID={`goal-${g.value}`}
          />
        ))}
      </View>
    </OnboardingShell>
  );
}
