/**
 * Nutrition Calculator Service
 * Centralize all nutrition calculations to ensure consistency across the app
 */

import {
  UserProfile,
  DailyGoal,
  ActivityLevel,
  GoalType,
  MealEntry,
  ExerciseEntry,
} from '@/models';

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

/** Returns the local YYYY-MM-DD for a Date (defaults to now). */
export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Today's ISO date. */
export function getTodayISO(): string {
  return toISODate(new Date());
}

/** Friendly label like "Thu, Aug 28". */
export function formatDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** ISO date `days` before `from` (negative => future). */
export function shiftDate(from: string, days: number): string {
  const [y, m, d] = from.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

// ---------------------------------------------------------------------------
// BMR / TDEE / macro targets
// ---------------------------------------------------------------------------

// BMR calculation using Mifflin-St Jeor Equation (most accurate for most populations)
export function calculateBMR(profile: UserProfile): number {
  if (!profile) return 2200;

  const { age = 30, sex = 'male', height = 170, weight = 70 } = profile;

  let bmr: number;
  if (sex.toLowerCase() === 'male') {
    bmr = 10 * weight + 6.25 * height - 5 * age + 5;
  } else {
    bmr = 10 * weight + 6.25 * height - 5 * age - 161;
  }

  return Math.max(1200, Math.min(5000, Math.round(bmr)));
}

// Activity multipliers
const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  [ActivityLevel.SEDENTARY]: 1.2,
  [ActivityLevel.LIGHT]: 1.375,
  [ActivityLevel.MODERATE]: 1.55,
  [ActivityLevel.ACTIVE]: 1.725,
  [ActivityLevel.VERY_ACTIVE]: 1.9,
};

// Goal adjustments (in kcal)
const GOAL_ADJUSTMENTS: Record<GoalType, number> = {
  [GoalType.LOSE]: -500,
  [GoalType.MAINTAIN]: 0,
  [GoalType.GAIN]: 500,
};

// Calculate daily calories based on profile
export function calculateDailyCalories(profile: UserProfile): number {
  if (!profile) return 2200;

  const bmr = calculateBMR(profile);
  const activityMultiplier = ACTIVITY_MULTIPLIERS[profile.activityLevel || ActivityLevel.MODERATE] || 1.55;
  const goalAdjustment = GOAL_ADJUSTMENTS[profile.goal || GoalType.MAINTAIN] || 0;

  const tdee = bmr * activityMultiplier;
  const adjustedCalories = tdee + goalAdjustment;

  return Math.max(1200, Math.min(4000, Math.round(adjustedCalories)));
}

// Calculate macro targets from a calorie target.
// Distribution: 25% protein / 45% carbs / 30% fat.
export function calculateMacroTargets(calories: number): { protein: number; carbs: number; fat: number } {
  const proteinCalories = calories * 0.25;
  const carbsCalories = calories * 0.45;
  const fatCalories = calories * 0.30;

  return {
    protein: Math.round(proteinCalories / 4),
    carbs: Math.round(carbsCalories / 4),
    fat: Math.round(fatCalories / 9),
  };
}

// Build a complete DailyGoal from a calorie target.
export function buildDailyGoal(calories: number, date: string = getTodayISO()): DailyGoal {
  const macros = calculateMacroTargets(calories);
  return {
    id: date,
    calories,
    protein: macros.protein,
    carbs: macros.carbs,
    fat: macros.fat,
    date,
  };
}

// Calculate complete daily goals from profile (convenience for onboarding/profile)
export function calculateNutritionTargets(profile: UserProfile): DailyGoal {
  const calories = calculateDailyCalories(profile);
  return buildDailyGoal(calories);
}

// ---------------------------------------------------------------------------
// Aggregations
// ---------------------------------------------------------------------------

export interface NutritionTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const EMPTY_TOTALS: NutritionTotals = { calories: 0, protein: 0, carbs: 0, fat: 0 };

/** Sum the nutrition of a set of meals. */
export function sumMeals(meals: MealEntry[]): NutritionTotals {
  return meals.reduce<NutritionTotals>(
    (acc, m) => ({
      calories: acc.calories + (m.calories || 0),
      protein: acc.protein + (m.protein || 0),
      carbs: acc.carbs + (m.carbs || 0),
      fat: acc.fat + (m.fat || 0),
    }),
    { ...EMPTY_TOTALS }
  );
}

/** Meals belonging to a specific ISO date (defaults to today). */
export function getMealsForDate(meals: MealEntry[], date: string = getTodayISO()): MealEntry[] {
  return meals.filter((m) => (m.date || '').slice(0, 10) === date);
}

/** Totals for a specific ISO date. */
export function getTotalsForDate(meals: MealEntry[], date: string = getTodayISO()): NutritionTotals {
  return sumMeals(getMealsForDate(meals, date));
}

/**
 * Daily intake summary.
 *   Gross intake = sum of food calories
 *   Net intake   = Gross intake - exercise calories
 *   Remaining    = Daily goal - Net intake
 * Exercise stays separate from food totals and is never mixed into macros.
 */
export interface DailySummary {
  grossCalories: number;
  exerciseCalories: number;
  netCalories: number;
  remainingCalories: number;
  overBudget: boolean;
  foodTotals: NutritionTotals;
}

export function getDailySummary(
  meals: MealEntry[],
  exercises: ExerciseEntry[],
  date: string,
  goalCalories: number
): DailySummary {
  const foodTotals = getTotalsForDate(meals, date);
  const exerciseCalories = exercises
    .filter((e) => (e.date || '').slice(0, 10) === date)
    .reduce((sum, e) => sum + (Number.isFinite(e.caloriesBurned) ? e.caloriesBurned : 0), 0);
  const grossCalories = foodTotals.calories;
  const netCalories = grossCalories - exerciseCalories;
  const safeGoal = Number.isFinite(goalCalories) ? goalCalories : 0;
  const remainingCalories = safeGoal - netCalories;
  return {
    grossCalories,
    exerciseCalories,
    netCalories,
    remainingCalories,
    overBudget: remainingCalories < 0,
    foodTotals,
  };
}

/**
 * Build a per-day calorie history for the last `days` days ending at `endDate`.
 * Only days that have logged meals are returned (so trends reflect real data).
 */
export function buildCalorieHistory(
  meals: MealEntry[],
  days: number = 7,
  endDate: string = getTodayISO()
): { date: string; calories: number }[] {
  const out: { date: string; calories: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = shiftDate(endDate, -i);
    const total = getTotalsForDate(meals, date);
    out.push({ date, calories: Math.round(total.calories) });
  }
  return out;
}

/**
 * Build weight history sorted ascending by date, optionally limited to the
 * most recent `limit` entries.
 */
export function buildWeightHistory(
  weights: { id: string; weight: number; date: string }[],
  limit?: number
): { id: string; weight: number; date: string }[] {
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return typeof limit === 'number' ? sorted.slice(-limit) : sorted;
}

/** Average of a list of numbers (0 when empty). */
export function average(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}
