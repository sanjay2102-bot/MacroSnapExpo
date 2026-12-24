import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAppContext } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Card } from '@/components/ui/Card';
import { BarChart, LineChart } from '@/components/ui/Charts';
import { ScreenHeader, StatCard, EmptyState } from '@/components/ui/Primitives';
import { formatDateLabel } from '@/utils/nutrition';

export default function TrackingScreen() {
  const router = useRouter();
  const { state, calorieHistory, weightHistory } = useAppContext();
  const theme = useTheme();

  const calHistory = calorieHistory(7);
  const weight = weightHistory(14);
  const goalCals = state.dailyGoal?.calories ?? 0;
  const avg =
    calHistory.length > 0
      ? Math.round(calHistory.reduce((s, d) => s + d.calories, 0) / calHistory.length)
      : 0;

  const onTrack = goalCals > 0 ? Math.round((avg / goalCals) * 100) : 0;

  const calBars = calHistory.map((d) => ({
    label: formatDateLabel(d.date).split(',')[0]?.slice(0, 3) || '–',
    value: Math.round(d.calories),
  }));

  const weightLine = weight.map((w) => ({
    label: formatDateLabel(w.date).split(',')[0]?.slice(0, 3) || '–',
    value: w.weight,
  }));

  const s = useThemedStyles((t) => ({
    container: { flex: 1, backgroundColor: t.colors.background },
    content: {
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingBottom: t.spacing[8],
      gap: t.spacing[5],
    },
    chartCard: {
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.xl,
      padding: t.spacing[4],
      ...t.shadows.xs,
      borderWidth: 1,
      borderColor: t.colors.borderLight,
    },
    chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: t.spacing[3] },
    chartTitle: { fontSize: 16, fontWeight: '700', color: t.colors.textPrimary },
    legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: t.spacing[2] },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendText: { fontSize: 12, color: t.colors.textSecondary },
    statGap: { gap: t.spacing[3] },
  }));

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.content}>
        <ScreenHeader
          title="Progress"
          subtitle="Your trends over time"
          onBack={() => router.back()}
          right={
            <TouchableOpacity
              onPress={() => router.push('/profile')}
              hitSlop={12}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primaryLight, alignItems: 'center', justifyContent: 'center' }}
            >
              <MaterialCommunityIcons name="account" size={22} color={theme.colors.primary} />
            </TouchableOpacity>
          }
        />

        <View style={s.statGap}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <StatCard label="7-day avg" value={avg} unit="kcal" accentColor={theme.colors.primary} hint={`Goal ${goalCals} kcal`} />
            <StatCard label="On track" value={`${onTrack}%`} accentColor={onTrack <= 105 && onTrack >= 90 ? theme.colors.success : theme.colors.warning} hint="of daily goal" />
          </View>
          {weight.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <StatCard label="Latest weight" value={weight[weight.length - 1].weight} unit="kg" />
              {weight.length >= 2 && (
                <StatCard
                  label="Change"
                  value={`${weight[weight.length - 1].weight - weight[0].weight >= 0 ? '+' : ''}${(weight[weight.length - 1].weight - weight[0].weight).toFixed(1)}`}
                  unit="kg"
                  accentColor={(weight[weight.length - 1].weight - weight[0].weight) <= 0 ? theme.colors.success : theme.colors.error}
                />
              )}
            </View>
          )}
        </View>

        {/* Calorie chart */}
        <Card variant="ghost" padding="none">
          <View style={s.chartCard}>
            <View style={s.chartHead}>
              <Text style={s.chartTitle}>Calories</Text>
              <Text style={{ fontSize: 12, color: theme.colors.textTertiary }}>Last 7 days</Text>
            </View>
            {calBars.some((b) => b.value > 0) ? (
              <BarChart data={calBars} goal={goalCals} testID="calorie-bar-chart" />
            ) : (
              <EmptyState icon="chart-line" title="No data yet" message="Log meals to see your calorie trend." />
            )}
            {goalCals > 0 && calBars.some((b) => b.value > 0) && (
              <View style={s.legend}>
                <View style={[s.legendDot, { backgroundColor: theme.colors.primary }]} />
                <Text style={s.legendText}>Consumed</Text>
                <View style={[s.legendDot, { backgroundColor: theme.colors.borderMedium, marginLeft: 12 }]} />
                <Text style={s.legendText}>Goal line</Text>
              </View>
            )}
          </View>
        </Card>

        {/* Weight chart */}
        <Card variant="ghost" padding="none">
          <View style={s.chartCard}>
            <View style={s.chartHead}>
              <Text style={s.chartTitle}>Weight</Text>
              <Text style={{ fontSize: 12, color: theme.colors.textTertiary }}>Logged entries</Text>
            </View>
            {weightLine.length >= 2 ? (
              <LineChart data={weightLine} unit="kg" testID="weight-line-chart" />
            ) : weightLine.length === 1 ? (
              <EmptyState icon="scale-bathroom" title="One entry logged" message={`Current: ${weightLine[0].value} kg. Add more from Profile to see a trend.`} />
            ) : (
              <EmptyState
                icon="scale-bathroom"
                title="No weight logged"
                message="Track your weight from Profile."
                action={
                  <TouchableOpacity onPress={() => router.push('/profile')}>
                    <Text style={{ color: theme.colors.primary, fontWeight: '600', fontSize: 14 }}>Go to Profile</Text>
                  </TouchableOpacity>
                }
              />
            )}
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
