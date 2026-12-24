export interface PortionRange {
  lowG: number;
  highG: number;
}

export interface StandardPortions {
  smallG: number;
  mediumG: number;
  largeG: number;
}

export type ScanMode = 'quick' | 'precision' | 'exact';

export interface FoodItem {
  id: string;
  name: string;
  estimatedServing: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre?: number;
  confidence?: number; // 0-1, when produced by the analysis service
  weightRange?: PortionRange;
  portionConfidence?: number; // 0-1, confidence in the weight estimate
  portionConfidenceLabel?: 'low' | 'medium' | 'high';
  scaleSource?: string;
  scaleBasis?: string;
  standardPortions?: StandardPortions;
  cookingMethod?: string;
  /** Name returned by the model before any database match. */
  originalName?: string;
}

export interface Nutrition {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

// AI Food Recognition Types
export interface RecognizedFoodItem {
  name: string;
  quantity: number;
  estimatedGrams: number;
  confidence: number; // 0-1
}

export interface FoodRecognitionResult {
  foodDetected: boolean;
  confidence: number; // 0-1 overall confidence
  items: RecognizedFoodItem[];
  message?: string; // For error/guidance messages
}

export interface FoodAnalysisResult {
  foods: FoodItem[];
  total: Nutrition;
  imageData?: string; // base64 (data url) of the analyzed image
  source?: 'local-estimator' | 'remote' | 'vision-ai';
  recognitionResult?: FoodRecognitionResult; // Raw AI recognition for review
  analysisId?: string;
  scanMode?: ScanMode;
  needsConfirmation?: boolean;
  warnings?: string[];
  pipelineMode?: string;
  totalCalorieRange?: { low: number; high: number };
}

export interface UserProfile {
  id?: string;
  age?: number;
  sex?: 'male' | 'female' | 'other';
  height?: number; // in cm
  weight?: number; // in kg (current)
  targetWeight?: number; // in kg (goal weight)
  activityLevel?: ActivityLevel;
  goal?: GoalType;
  dailyCalories?: number;
  dailyProtein?: number;
  dailyCarbs?: number;
  dailyFat?: number;
}

export enum ActivityLevel {
  SEDENTARY = 'sedentary',
  LIGHT = 'light',
  MODERATE = 'moderate',
  ACTIVE = 'active',
  VERY_ACTIVE = 'veryActive'
}

export enum GoalType {
  MAINTAIN = 'maintain',
  LOSE = 'lose',
  GAIN = 'gain'
}

export interface DailyGoal {
  id: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  date: string; // ISO date string (YYYY-MM-DD)
}

export interface Food {
  id: string;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealEntry {
  id: string;
  foodName: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealType: MealType;
  date: string; // ISO date string (YYYY-MM-DD)
  imageData?: string; // base64 (data url) or URI
  source?: 'manual' | 'search' | 'analysis';
  /** Optional free-text note shown under the item in the diary. */
  notes?: string;
}

export enum MealType {
  BREAKFAST = 'breakfast',
  LUNCH = 'lunch',
  DINNER = 'dinner',
  SNACK = 'snack'
}

export interface WeightEntry {
  id: string;
  weight: number; // in kg
  date: string; // ISO date string (YYYY-MM-DD)
}

export interface ExerciseEntry {
  id: string;
  name: string;
  caloriesBurned: number;
  durationMinutes?: number;
  date: string; // local ISO date (YYYY-MM-DD)
}

export interface DailyNutrition {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  caloriesRemaining: number;
}

// Convenience ordering used across the UI
export const MEAL_ORDER: MealType[] = [
  MealType.BREAKFAST,
  MealType.LUNCH,
  MealType.DINNER,
  MealType.SNACK,
];
