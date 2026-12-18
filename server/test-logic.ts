/**
 * Pure logic tests (no server needed).
 * Run with: cd server && npx tsx test-logic.ts
 */
import {
  toISODate,
  getTodayISO,
  shiftDate,
  calculateBMR,
  calculateDailyCalories,
  calculateMacroTargets,
  buildDailyGoal,
  sumMeals,
  getMealsForDate,
  getTotalsForDate,
  buildCalorieHistory,
  buildWeightHistory,
  getDailySummary,
} from '../src/utils/nutrition';
import { FOOD_DATABASE, searchFoods } from '../src/data/foods';
import { calculateNutritionFromEntry, findBestDatabaseMatch, getReferenceGrams } from '../src/utils/foodNameMatching';
import { ActivityLevel, GoalType, MealEntry, MealType } from '../src/models';

const results: { name: string; pass: boolean; detail?: string }[] = [];
function check(name: string, pass: boolean, detail = '') {
  results.push({ name, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
}
function eq(name: string, actual: unknown, expected: unknown) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

// --- Date helpers (local timezone, no UTC shift) ---
eq('toISODate formats local date', toISODate(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
eq('toISODate pads month/day', toISODate(new Date(2026, 11, 31)), '2026-12-31');
eq('getTodayISO matches local date', getTodayISO(), toISODate(new Date()));
eq('shiftDate crosses month boundary', shiftDate('2026-03-01', -1), '2026-02-28');
eq('shiftDate crosses year boundary', shiftDate('2025-12-31', 1), '2026-01-01');
eq('shiftDate handles leap day', shiftDate('2028-02-28', 1), '2028-02-29');

// --- BMR / calorie math (Mifflin-St Jeor) ---
eq('BMR male 30y 175cm 70kg', calculateBMR({ age: 30, sex: 'male', height: 175, weight: 70 }), 1649);
eq('BMR female 30y 165cm 60kg', calculateBMR({ age: 30, sex: 'female', height: 165, weight: 60 }), 1320);
const maintain = calculateDailyCalories({ age: 30, sex: 'male', height: 175, weight: 70, activityLevel: ActivityLevel.MODERATE, goal: GoalType.MAINTAIN });
const lose = calculateDailyCalories({ age: 30, sex: 'male', height: 175, weight: 70, activityLevel: ActivityLevel.MODERATE, goal: GoalType.LOSE });
const gain = calculateDailyCalories({ age: 30, sex: 'male', height: 175, weight: 70, activityLevel: ActivityLevel.MODERATE, goal: GoalType.GAIN });
check('lose goal is maintain - 500', lose === maintain - 500, `${maintain} -> ${lose}`);
check('gain goal is maintain + 500', gain === maintain + 500, `${maintain} -> ${gain}`);
check('calorie floor is 1200', calculateDailyCalories({ age: 80, sex: 'female', height: 140, weight: 40, activityLevel: ActivityLevel.SEDENTARY, goal: GoalType.LOSE }) >= 1200);

// --- Macros / goal ---
const macros = calculateMacroTargets(2000);
eq('macro targets for 2000 kcal', macros, { protein: 125, carbs: 225, fat: 67 });
const goal = buildDailyGoal(2200, '2026-05-01');
eq('buildDailyGoal stores date', [goal.date, goal.calories, goal.id], ['2026-05-01', 2200, '2026-05-01']);

// --- Meal aggregation / net intake ---
const meals: MealEntry[] = [
  { id: '1', foodName: 'Oats', serving: '50g', calories: 200, protein: 8, carbs: 30, fat: 4, mealType: MealType.BREAKFAST, date: '2026-05-01' },
  { id: '2', foodName: 'Roti', serving: '40g', calories: 100, protein: 3, carbs: 18, fat: 2, mealType: MealType.LUNCH, date: '2026-05-01' },
  { id: '3', foodName: 'Apple', serving: '1', calories: 95, protein: 0.5, carbs: 25, fat: 0.3, mealType: MealType.SNACK, date: '2026-05-02' },
];
eq('sumMeals totals', sumMeals(meals), { calories: 395, protein: 11.5, carbs: 73, fat: 6.3 });
eq('getMealsForDate filters', getMealsForDate(meals, '2026-05-01').map((m) => m.id), ['1', '2']);
eq('getTotalsForDate totals', getTotalsForDate(meals, '2026-05-01'), { calories: 300, protein: 11, carbs: 48, fat: 6 });
const history = buildCalorieHistory(meals, 3, '2026-05-02');
eq('calorie history length', history.length, 3);
eq('calorie history values', history.map((h) => h.calories), [0, 300, 95]);
const weights = [
  { id: 'b', weight: 70, date: '2026-05-02' },
  { id: 'a', weight: 71, date: '2026-05-01' },
];
eq('weight history sorts ascending', buildWeightHistory(weights).map((w) => w.id), ['a', 'b']);
eq('weight history limit', buildWeightHistory(weights, 1).map((w) => w.id), ['b']);

// --- Food database ---
check('food database has at least 150 entries', FOOD_DATABASE.length >= 150, `${FOOD_DATABASE.length} entries`);
const names = FOOD_DATABASE.map((f) => f.name.toLowerCase());
const dupes = names.filter((n, i) => names.indexOf(n) !== i);
eq('no duplicate food names', dupes, []);
for (const required of ['roti', 'chapati', 'dosa', 'rice', 'egg', 'chicken', 'paneer', 'oats', 'salmon', 'shrimp', 'whey protein powder', 'banana', 'quinoa', 'greek yogurt (plain)']) {
  check(`database covers "${required}"`, searchFoods(required).length > 0);
}
check('searchFoods is case-insensitive', searchFoods('ROTI').some((f) => f.name === 'Roti'));
check('searchFoods partial autocomplete "chick"', searchFoods('chick').some((f) => f.name.toLowerCase().includes('chicken')));
check('searchFoods exact result ranks first', searchFoods('roti')[0]?.name === 'Roti', searchFoods('roti')[0]?.name);
check('searchFoods typo "chiken" still finds chicken', searchFoods('chiken').some((f) => /chicken/i.test(f.name)), searchFoods('chiken').slice(0, 3).map((f) => f.name).join(', '));
check('searchFoods typo "biryni" still finds biryani', searchFoods('biryni').some((f) => /biryani/i.test(f.name)), searchFoods('biryni').slice(0, 3).map((f) => f.name).join(', '));
check('searchFoods empty query returns nothing', searchFoods('').length === 0 && searchFoods('   ').length === 0);
check('searchFoods garbage does not return unrelated foods', searchFoods('zzzzqqq').length === 0, `${searchFoods('zzzzqqq').length} results`);

// --- Gross / net / remaining summary ---
const summaryMeals: MealEntry[] = [
  { id: 's1', foodName: 'Roti', serving: '80g', calories: 200, protein: 6, carbs: 36, fat: 4, mealType: MealType.LUNCH, date: '2026-12-18' },
  { id: 's2', foodName: 'Dal', serving: '250g', calories: 300, protein: 10, carbs: 50, fat: 8, mealType: MealType.LUNCH, date: '2026-12-18' },
  { id: 's3', foodName: 'Old meal', serving: '1', calories: 500, protein: 20, carbs: 60, fat: 20, mealType: MealType.DINNER, date: '2026-12-17' },
];
const summaryExercises = [
  { id: 'e1', name: 'Run', caloriesBurned: 250, durationMinutes: 30, date: '2026-12-18' },
  { id: 'e2', name: 'Old run', caloriesBurned: 999, date: '2026-12-16' },
];
const daySummary = getDailySummary(summaryMeals, summaryExercises, '2026-12-18', 2000);
eq('daily summary gross = food only', daySummary.grossCalories, 500);
eq('daily summary exercise for that day only', daySummary.exerciseCalories, 250);
eq('daily summary net = gross - exercise', daySummary.netCalories, 250);
eq('daily summary remaining = goal - net', daySummary.remainingCalories, 1750);
check('daily summary not over budget', !daySummary.overBudget);
const overSummary = getDailySummary(summaryMeals, summaryExercises, '2026-12-18', 200);
check('daily summary over budget flagged', overSummary.overBudget && overSummary.remainingCalories === -50, `remaining=${overSummary.remainingCalories}`);
const noExercise = getDailySummary(summaryMeals, [], '2026-12-18', 2000);
check('net equals gross without exercise', noExercise.netCalories === noExercise.grossCalories && noExercise.netCalories === 500);
check('all foods have non-negative macros', FOOD_DATABASE.every((f) => f.calories >= 0 && f.protein >= 0 && f.carbs >= 0 && f.fat >= 0));
check('all servings contain a gram/ml reference', FOOD_DATABASE.every((f) => /(\d+(?:\.\d+)?)\s*(g|gram|grams|ml)\b/i.test(f.serving)), '');

// --- Nutrition scaling ---
const roti = FOOD_DATABASE.find((f) => f.name === 'Roti')!;
eq('reference grams parses "1 medium roti (40g)"', getReferenceGrams(roti.serving), 40);
eq('Roti 40g matches serving', calculateNutritionFromEntry(roti, 40), { calories: 100, protein: 3, carbs: 18, fat: 2, source: 'verified', confidence: 1, details: 'From database: Roti (1 medium roti (40g))', matchedEntry: roti });
const rotiHalf = calculateNutritionFromEntry(roti, 20);
check('Roti 20g halves calories', rotiHalf.calories === 50, `${rotiHalf.calories}`);
const biryani = FOOD_DATABASE.find((f) => f.name === 'Chicken Biryani')!;
check('Chicken Biryani 350g scales proportionally', calculateNutritionFromEntry(biryani, 350).calories === 539, `${calculateNutritionFromEntry(biryani, 350).calories}`);

// --- Name matching guardrails (burger must not become yogurt) ---
const burgerMatch = findBestDatabaseMatch('Cheeseburger');
check('Cheeseburger resolves to a burger entry', !!burgerMatch.entry && /burger/i.test(burgerMatch.entry.name), `${burgerMatch.entry?.name} score=${burgerMatch.score}`);
const yogurtForBurger = FOOD_DATABASE.find((f) => f.name === 'Plain Yogurt');
check('Cheeseburger is not mapped to Plain Yogurt', burgerMatch.entry !== yogurtForBurger);
const dosaMatch = findBestDatabaseMatch('Masala Dosa');
check('Masala Dosa resolves to Masala Dosa (not plain Dosa)', dosaMatch.entry?.name === 'Masala Dosa', `${dosaMatch.entry?.name} score=${dosaMatch.score}`);
const pulaoMatch = findBestDatabaseMatch('Veg Pulao');
check('Veg Pulao resolves to Veg Pulao', pulaoMatch.entry?.name === 'Veg Pulao', `${pulaoMatch.entry?.name} score=${pulaoMatch.score}`);
const curryMatch = findBestDatabaseMatch('Curry');
check('generic Curry resolves to a curry dish, not Spices', !!curryMatch.entry && /curry/i.test(curryMatch.entry.name) && !/spices/i.test(curryMatch.entry.name), `${curryMatch.entry?.name} score=${curryMatch.score}`);
const raitaMatch = findBestDatabaseMatch('Raita');
check('Raita has a database entry', !!raitaMatch.entry && /raita/i.test(raitaMatch.entry.name) && raitaMatch.score >= 70, `${raitaMatch.entry?.name} score=${raitaMatch.score}`);
const chickenCurryMatch = findBestDatabaseMatch('Chicken Curry');
check('Chicken Curry resolves to Chicken Curry', chickenCurryMatch.entry?.name === 'Chicken Curry', `${chickenCurryMatch.entry?.name} score=${chickenCurryMatch.score}`);
const spicesMatch = findBestDatabaseMatch('Spices (mixed)');
check('Explicit Spices still resolves to Spices (mixed)', spicesMatch.entry?.name === 'Spices (mixed)', `${spicesMatch.entry?.name} score=${spicesMatch.score}`);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} logic tests passed`);
process.exit(failed.length ? 1 : 0);
