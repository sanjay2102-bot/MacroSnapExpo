import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppContext } from '@/context/AppContext';
import { OnboardingShell } from './_shell';
import { SelectCard } from '@/components/ui/Primitives';

const OPTIONS: { label: string; value: 'male' | 'female' | 'other'; icon: string }[] = [
  { label: 'Male', value: 'male', icon: 'gender-male' },
  { label: 'Female', value: 'female', icon: 'gender-female' },
  { label: 'Other', value: 'other', icon: 'gender-transgender' },
];

export default function SexScreen() {
  const router = useRouter();
  const { state, setUserProfile } = useAppContext();
  const current = state.userProfile?.sex;

  const handleSelect = (sex: 'male' | 'female' | 'other') => {
    setUserProfile({ ...state.userProfile, sex });
    router.push('/(onboarding)/height-weight');
  };

  return (
    <OnboardingShell
      step={2}
      title="What's your sex?"
      subtitle="This affects metabolic calculations"
      onNext={current ? () => router.push('/(onboarding)/height-weight') : undefined}
      nextDisabled={!current}
      onBack={() => router.back()}
    >
      <View style={{ gap: 12 }}>
        {OPTIONS.map((o) => (
          <SelectCard
            key={o.value}
            icon={o.icon}
            title={o.label}
            selected={current === o.value}
            onPress={() => handleSelect(o.value)}
            testID={`sex-${o.value}`}
          />
        ))}
      </View>
    </OnboardingShell>
  );
}
