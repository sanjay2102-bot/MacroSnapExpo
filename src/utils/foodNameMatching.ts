/**
 * Food Name Normalization & Ingredient Mapping System
 * ---------------------------------------------------------------------------
 * Provides robust fuzzy matching and ingredient decomposition for composite foods
 * that aren't directly in FOOD_DATABASE.
 *
 * This decouples AI food identification from nutrition lookup, enabling:
 * - Normalized food name matching (handles variations like "Chickpea Salad" vs "Chana Salad")
 * - Ingredient-level nutrition calculation when exact database match fails
 * - Clear nutrition source tracking (verified/ingredient-based/estimated/unavailable)
 */

import { FOOD_DATABASE, FoodDBEntry } from '../data/foods';

// ---------------------------------------------------------------------------
// Nutrition Source Types
// ---------------------------------------------------------------------------

export type NutritionSource =
  | 'verified'          // Exact match in FOOD_DATABASE
  | 'ingredient-based'  // Calculated from detected ingredients
  | 'estimated'         // Rough estimate when no reliable calculation possible
  | 'unavailable';      // Cannot determine nutrition

export interface NutritionInfo {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: NutritionSource;
  confidence: number; // 0-1: confidence in the nutrition values
  details?: string;   // Human-readable explanation of source
  matchedEntry?: FoodDBEntry;
  ingredients?: IngredientNutrition[];
}

export interface IngredientNutrition {
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  dbMatch: boolean;
  matchedEntry?: FoodDBEntry;
}

export interface FoodMatchResult {
  normalizedName: string;
  match: FoodDBEntry | null;
  score: number;
  nutrition: NutritionInfo | null;
  ingredients?: IngredientNutrition[];
}

// ---------------------------------------------------------------------------
// Food Name Normalization
// ---------------------------------------------------------------------------

// Common food name variations and synonyms
const FOOD_SYNONYMS: Record<string, string[]> = {
  'chickpea': ['chick pea', 'chana', 'garbanzo', 'bengal gram'],
  'paneer': ['cottage cheese', 'indian cheese'],
  'chicken': ['chicken breast', 'chicken thigh', 'murgh'],
  'mutton': ['goat', 'lamb'],
  'rice': ['white rice', 'steamed rice', 'boiled rice'],
  'dal': ['lentil', 'daal', 'sambhar', 'sambar'],
  'roti': ['chapati', 'phulka', 'whole wheat flatbread'],
  'naan': ['tandoori naan', 'butter naan'],
  'paratha': ['parantha', 'stuffed paratha'],
  'biryani': ['biriyani'],
  'salad': ['mixed salad', 'vegetable salad'],
  'dosa': ['dose'],
  'idli': ['idly', 'steamed rice cake'],
  'vada': ['wada', 'medu vada'],
  'sambar': ['sambhar', 'lentil stew'],
  'rasam': ['rasam soup'],
  'upma': ['uppma', 'rava upma'],
  'poha': ['pohaa', 'flattened rice'],
  'uttapam': ['uttpam', 'thick dosa'],
};

// Common composite food patterns and their typical ingredients
const COMPOSITE_FOOD_PATTERNS: Record<string, { ingredients: string[]; description: string }> = {
  'chickpea salad': {
    ingredients: ['chickpea', 'cucumber', 'onion', 'tomato', 'paneer', 'oil'],
    description: 'Chickpea salad typically contains chickpeas, cucumber, onion, tomato, optional paneer/tofu, and dressing/oil',
  },
  'chicken salad': {
    ingredients: ['chicken', 'cucumber', 'onion', 'tomato', 'lettuce', 'mayonnaise'],
    description: 'Chicken salad typically contains chicken, vegetables, and dressing',
  },
  'paneer salad': {
    ingredients: ['paneer', 'cucumber', 'onion', 'tomato', 'lettuce', 'oil'],
    description: 'Paneer salad typically contains paneer, vegetables, and dressing',
  },
  'egg salad': {
    ingredients: ['egg', 'mayonnaise', 'onion', 'celery'],
    description: 'Egg salad typically contains boiled eggs, mayonnaise, and vegetables',
  },
  'tuna salad': {
    ingredients: ['tuna', 'mayonnaise', 'onion', 'celery'],
    description: 'Tuna salad typically contains canned tuna, mayonnaise, and vegetables',
  },
  'biryani': {
    ingredients: ['rice', 'chicken', 'onion', 'tomato', 'yogurt', 'oil', 'spices'],
    description: 'Biryani typically contains rice, meat/vegetables, onions, tomatoes, yogurt, oil, and spices',
  },
  'pulao': {
    ingredients: ['rice', 'onion', 'carrot', 'pea', 'oil', 'spices'],
    description: 'Pulao typically contains rice, mixed vegetables, and oil',
  },
  'chicken curry': {
    ingredients: ['chicken', 'onion', 'tomato', 'oil', 'spices'],
    description: 'Chicken curry typically contains chicken, onion, tomato, oil, and spices',
  },
  'paneer curry': {
    ingredients: ['paneer', 'onion', 'tomato', 'cream', 'oil', 'spices'],
    description: 'Paneer curry typically contains paneer, onion, tomato, cream, oil, and spices',
  },
  'dal rice': {
    ingredients: ['dal', 'rice'],
    description: 'Dal rice is a combination of lentils and rice',
  },
  'dal chawal': {
    ingredients: ['dal', 'rice'],
    description: 'Dal chawal is a combination of lentils and rice',
  },
  'rajma rice': {
    ingredients: ['rajma', 'rice'],
    description: 'Rajma rice is a combination of kidney beans and rice',
  },
  'chole rice': {
    ingredients: ['chana masala', 'rice'],
    description: 'Chole rice is a combination of chickpea curry and rice',
  },
  'sandwich': {
    ingredients: ['bread', 'butter', 'vegetable'],
    description: 'Sandwich typically contains bread with fillings',
  },
  'wrap': {
    ingredients: ['tortilla', 'chicken', 'lettuce', 'sauce'],
    description: 'Wrap typically contains tortilla with protein and vegetables',
  },
  'burger': {
    ingredients: ['burger bun', 'beef patty', 'cheese', 'lettuce', 'tomato', 'mayonnaise'],
    description: 'Burger typically contains bun, patty, cheese, vegetables, and sauce',
  },
  'pizza': {
    ingredients: ['pizza base', 'cheese', 'tomato sauce', 'topping'],
    description: 'Pizza typically contains base, cheese, sauce, and toppings',
  },
  'toast with jam': {
    ingredients: ['toast', 'jam'],
    description: 'Toast with jam typically contains toast and fruit jam',
  },
  'toast with butter': {
    ingredients: ['toast', 'butter'],
    description: 'Toast with butter typically contains toast and butter',
  },
  'bread and jam': {
    ingredients: ['bread', 'jam'],
    description: 'Bread with jam typically contains bread and fruit jam',
  },
  'bread and butter': {
    ingredients: ['bread', 'butter'],
    description: 'Bread with butter typically contains bread and butter',
  },
};

/**
 * Normalize a food name by:
 * 1. Lowercasing and trimming
 * 2. Replacing known synonyms
 * 3. Removing common filler words
 */
export function normalizeFoodName(name: string): string {
  let normalized = name.toLowerCase().trim();

  // Replace synonyms
  for (const [canonical, synonyms] of Object.entries(FOOD_SYNONYMS)) {
    for (const synonym of synonyms) {
      const regex = new RegExp(`\\b${synonym}\\b`, 'gi');
      normalized = normalized.replace(regex, canonical);
    }
  }

  // Remove common filler words
  const fillerWords = [
    'fresh', 'cooked', 'steamed', 'boiled', 'fried', 'grilled', 'roasted',
    'baked', 'raw', 'homemade', 'style', 'indian', 'authentic', 'traditional',
    'delicious', 'tasty', 'spicy', 'mild', 'hot', 'large', 'medium', 'small',
    'portion', 'serving', 'bowl', 'plate', 'cup', 'piece', 'pieces',
  ];
  for (const word of fillerWords) {
    normalized = normalized.replace(new RegExp(`\\b${word}\\b`, 'gi'), ' ');
  }

  // Clean up whitespace
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

/**
 * Check if a food name matches a known composite pattern
 */
export function findCompositePattern(name: string): { pattern: string; ingredients: string[]; description: string } | null {
  const normalized = normalizeFoodName(name);
  
  for (const [pattern, data] of Object.entries(COMPOSITE_FOOD_PATTERNS)) {
    const patternNormalized = normalizeFoodName(pattern);
    // Only match when the input names the full composite dish. Reverse
    // matching made a generic "Curry" behave like "Chicken Curry".
    if (normalized === patternNormalized || normalized.includes(patternNormalized)) {
      return { pattern, ...data };
    }
  }
  
  return null;
}

/**
 * Find the best database match for a food name using multiple strategies
 */
export function findBestDatabaseMatch(name: string): { entry: FoodDBEntry | null; score: number; strategy: string } {
  const raw = name.toLowerCase().trim();
  if (!raw) return { entry: null, score: 0, strategy: 'empty' };

  // Strategy 0: exact raw name match, before synonym rewriting. This keeps
  // distinct dishes (e.g. "Masala Dosa", "Veg Pulao") from collapsing into
  // a simpler dish with different calories.
  for (const food of FOOD_DATABASE) {
    if (food.name.toLowerCase() === raw) {
      return { entry: food, score: 100, strategy: 'exact-name' };
    }
  }

  const normalized = normalizeFoodName(name);
  if (!normalized) return { entry: null, score: 0, strategy: 'empty' };

  let best: FoodDBEntry | null = null;
  let bestScore = 0;
  let bestStrategy = 'none';

  // Strategy 1: Exact name match (after normalization)
  for (const food of FOOD_DATABASE) {
    const foodNorm = normalizeFoodName(food.name);
    if (foodNorm === normalized) {
      return { entry: food, score: 100, strategy: 'exact-normalized' };
    }
  }

  // Strategy 2: Keyword exact match
  for (const food of FOOD_DATABASE) {
    for (const kw of food.keywords) {
      const kwNorm = normalizeFoodName(kw);
      if (kwNorm === normalized) {
        return { entry: food, score: 95, strategy: 'keyword-exact' };
      }
    }
  }

  // Strategy 3: Original matchFoodName logic (substring + token matching)
  for (const food of FOOD_DATABASE) {
    let score = 0;
    const foodNameLower = food.name.toLowerCase();

    if (foodNameLower === normalized) {
      score = 100;
    } else if (foodNameLower.includes(normalized) || normalized.includes(foodNameLower)) {
      score = 70;
    } else {
      const nameTokens = new Set(normalized.split(/[^a-z0-9]+/).filter(Boolean));
      for (const kw of food.keywords) {
        const kwLower = kw.toLowerCase();
        if (kwLower === normalized) {
          score = Math.max(score, 80);
        } else if (kwLower.includes(normalized) || normalized.includes(kwLower)) {
          score = Math.max(score, 60);
        } else {
          const kwTokens = kwLower.split(/[^a-z0-9]+/).filter(Boolean);
          if (kwTokens.length > 0 && kwTokens.every((t) => nameTokens.has(t))) {
            score = Math.max(score, 50);
          }
        }
      }
    }

    if (score > bestScore) {
      best = food;
      bestScore = score;
      bestStrategy = 'substring-token';
    }
  }

  // Strategy 4: Fuzzy token overlap (for composite foods)
  if (bestScore < 50) {
    const nameTokens = new Set(normalized.split(/[^a-z0-9]+/).filter(Boolean));
    for (const food of FOOD_DATABASE) {
      const foodTokens = new Set(
        (food.name + ' ' + food.keywords.join(' '))
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(Boolean)
      );
      
      let overlap = 0;
      for (const token of nameTokens) {
        if (foodTokens.has(token)) overlap++;
      }
      
      if (nameTokens.size > 0) {
        const score = Math.round((overlap / nameTokens.size) * 40); // Max 40 for fuzzy
        if (score > bestScore) {
          best = food;
          bestScore = score;
          bestStrategy = 'fuzzy-token-overlap';
        }
      }
    }
  }

  return { entry: best, score: bestScore, strategy: bestStrategy };
}

/**
 * Extract reference grams from serving string
 */
export function getReferenceGrams(serving: string): number {
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i);
  return m ? parseFloat(m[1]) : 100;
}

/**
 * Calculate nutrition for a food item at specific grams from a database entry
 */
export function calculateNutritionFromEntry(entry: FoodDBEntry, grams: number): NutritionInfo {
  const refGrams = getReferenceGrams(entry.serving);
  const scale = grams / refGrams;
  
  return {
    calories: Math.round(entry.calories * scale),
    protein: Math.round(entry.protein * scale * 10) / 10,
    carbs: Math.round(entry.carbs * scale * 10) / 10,
    fat: Math.round(entry.fat * scale * 10) / 10,
    source: 'verified',
    confidence: 1.0,
    details: `From database: ${entry.name} (${entry.serving})`,
    matchedEntry: entry,
  };
}

/**
 * Look up a single ingredient in the database and calculate its nutrition
 */
function lookupIngredient(ingredientName: string, estimatedGrams: number): IngredientNutrition {
  const { entry, score, strategy } = findBestDatabaseMatch(ingredientName);
  
  if (entry && score >= 50) {
    const refGrams = getReferenceGrams(entry.serving);
    const scale = estimatedGrams / refGrams;
    
    return {
      name: ingredientName,
      grams: estimatedGrams,
      calories: Math.round(entry.calories * scale),
      protein: Math.round(entry.protein * scale * 10) / 10,
      carbs: Math.round(entry.carbs * scale * 10) / 10,
      fat: Math.round(entry.fat * scale * 10) / 10,
      dbMatch: true,
      matchedEntry: entry,
    };
  }
  
  // No reliable match found
  return {
    name: ingredientName,
    grams: estimatedGrams,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    dbMatch: false,
  };
}

/**
 * Estimate ingredient quantities for a composite food
 * Uses heuristic proportions based on typical recipes
 */
function estimateIngredientQuantities(
  compositeName: string,
  totalGrams: number,
  ingredients: string[]
): Map<string, number> {
  const quantities = new Map<string, number>();
  
  // Heuristic proportions for common composite foods
  const proportions: Record<string, Record<string, number>> = {
    'chickpea salad': { chickpea: 0.5, cucumber: 0.15, onion: 0.1, tomato: 0.15, paneer: 0.08, oil: 0.02 },
    'chicken salad': { chicken: 0.4, cucumber: 0.15, onion: 0.1, tomato: 0.1, lettuce: 0.15, mayonnaise: 0.1 },
    'paneer salad': { paneer: 0.35, cucumber: 0.2, onion: 0.1, tomato: 0.2, lettuce: 0.1, oil: 0.05 },
    'egg salad': { egg: 0.5, mayonnaise: 0.25, onion: 0.15, celery: 0.1 },
    'tuna salad': { tuna: 0.5, mayonnaise: 0.25, onion: 0.15, celery: 0.1 },
    'biryani': { rice: 0.45, chicken: 0.25, onion: 0.1, tomato: 0.05, yogurt: 0.05, oil: 0.05, spices: 0.05 },
    'pulao': { rice: 0.6, onion: 0.1, carrot: 0.1, pea: 0.1, oil: 0.05, spices: 0.05 },
    'chicken curry': { chicken: 0.4, onion: 0.2, tomato: 0.15, oil: 0.15, spices: 0.1 },
    'paneer curry': { paneer: 0.3, onion: 0.2, tomato: 0.15, cream: 0.1, oil: 0.15, spices: 0.1 },
    'dal rice': { dal: 0.5, rice: 0.5 },
    'dal chawal': { dal: 0.5, rice: 0.5 },
    'rajma rice': { 'rajma masala': 0.5, rice: 0.5 },
    'chole rice': { 'chana masala': 0.5, rice: 0.5 },
    'sandwich': { bread: 0.5, butter: 0.1, vegetable: 0.4 },
    'wrap': { tortilla: 0.3, chicken: 0.3, lettuce: 0.2, sauce: 0.2 },
    'burger': { 'burger bun': 0.3, 'beef patty': 0.3, cheese: 0.1, lettuce: 0.1, tomato: 0.1, mayonnaise: 0.1 },
    'pizza': { 'pizza base': 0.35, cheese: 0.25, 'tomato sauce': 0.15, topping: 0.25 },
      'toast with jam': { toast: 0.7, jam: 0.3 },
      'toast with butter': { toast: 0.85, butter: 0.15 },
      'bread and jam': { bread: 0.7, jam: 0.3 },
      'bread and butter': { bread: 0.85, butter: 0.15 },
    };
  
  const normalized = normalizeFoodName(compositeName);
  const prop = proportions[normalized];
  
  if (prop) {
    // Use known proportions
    for (const [ing, ratio] of Object.entries(prop)) {
      quantities.set(ing, Math.round(totalGrams * ratio));
    }
  } else {
    // Equal distribution fallback
    const perIngredient = Math.round(totalGrams / ingredients.length);
    for (const ing of ingredients) {
      quantities.set(ing, perIngredient);
    }
  }
  
  return quantities;
}

/**
 * Calculate nutrition from detected ingredients (ingredient-based calculation)
 */
export function calculateIngredientNutrition(
  foodName: string,
  totalGrams: number,
  detectedIngredients?: string[]
): { nutrition: NutritionInfo; ingredients: IngredientNutrition[] } | null {
  // If AI didn't provide ingredients, try to infer from composite patterns
  let ingredients = detectedIngredients;
  let pattern: { ingredients: string[]; description: string } | null = null;
  
  if (!ingredients || ingredients.length === 0) {
    const composite = findCompositePattern(foodName);
    if (composite) {
      ingredients = composite.ingredients;
      pattern = composite;
    }
  }
  
  if (!ingredients || ingredients.length === 0) {
    return null;
  }
  
  // Estimate quantities for each ingredient
  const quantities = estimateIngredientQuantities(foodName, totalGrams, ingredients);
  
  // Look up each ingredient
  const ingredientNutrition: IngredientNutrition[] = [];
  let totalCalories = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let matchedCount = 0;
  
  for (const ing of ingredients) {
    const grams = quantities.get(ing) || 0;
    if (grams <= 0) continue;
    
    const nutrition = lookupIngredient(ing, grams);
    ingredientNutrition.push(nutrition);
    
    if (nutrition.dbMatch) {
      matchedCount++;
      totalCalories += nutrition.calories;
      totalProtein += nutrition.protein;
      totalCarbs += nutrition.carbs;
      totalFat += nutrition.fat;
    }
  }
  
  // Determine confidence based on how many ingredients matched
  const matchRatio = ingredients.length > 0 ? matchedCount / ingredients.length : 0;
  const confidence = Math.min(0.9, matchRatio * 0.85); // Cap at 90% for ingredient-based
  
  // If we have at least some matched ingredients, return calculated nutrition
  if (matchedCount > 0 && (totalCalories > 0 || totalProtein > 0 || totalCarbs > 0 || totalFat > 0)) {
    return {
      nutrition: {
        calories: totalCalories,
        protein: Math.round(totalProtein * 10) / 10,
        carbs: Math.round(totalCarbs * 10) / 10,
        fat: Math.round(totalFat * 10) / 10,
        source: 'ingredient-based',
        confidence,
        details: pattern
          ? `Calculated from ${matchedCount}/${ingredients.length} ingredients: ${pattern.description}`
          : `Calculated from ${matchedCount}/${ingredients.length} detected ingredients`,
        ingredients: ingredientNutrition,
      },
      ingredients: ingredientNutrition,
    };
  }
  
  return null;
}

/**
 * Main function: Resolve food name to nutrition with full fallback chain
 */
export function resolveFoodNutrition(
  aiFoodName: string,
  estimatedGrams: number,
  detectedIngredients?: string[]
): FoodMatchResult {
  const normalized = normalizeFoodName(aiFoodName);
  console.log(`[foodMatch] Resolving: "${aiFoodName}" -> normalized: "${normalized}", grams: ${estimatedGrams}`);
  
  // Step 1: Try exact/verified database match
  const { entry, score, strategy } = findBestDatabaseMatch(aiFoodName);
  
  if (entry && score >= 70) {
    // Strong match - use verified database nutrition
    const nutrition = calculateNutritionFromEntry(entry, estimatedGrams);
    console.log(`[foodMatch] Verified match (${strategy}, score=${score}): ${entry.name}`);
    return {
      normalizedName: normalized,
      match: entry,
      score,
      nutrition,
    };
  }
  
  // Step 2: Try ingredient-based calculation
  const ingredientResult = calculateIngredientNutrition(aiFoodName, estimatedGrams, detectedIngredients);
  
  if (ingredientResult) {
    console.log(`[foodMatch] Ingredient-based calculation: ${ingredientResult.nutrition.calories} kcal (confidence: ${ingredientResult.nutrition.confidence})`);
    return {
      normalizedName: normalized,
      match: null,
      score: Math.round(ingredientResult.nutrition.confidence * 100),
      nutrition: ingredientResult.nutrition,
      ingredients: ingredientResult.ingredients,
    };
  }
  
  // Step 3: Weak database match (score 40-69) - mark as estimated
  if (entry && score >= 40) {
    const nutrition = calculateNutritionFromEntry(entry, estimatedGrams);
    nutrition.source = 'estimated';
    nutrition.confidence = 0.5;
    nutrition.details = `Weak database match (${strategy}, score=${score}): ${entry.name} — nutrition may be inaccurate`;
    console.log(`[foodMatch] Weak/estimated match (${strategy}, score=${score}): ${entry.name}`);
    return {
      normalizedName: normalized,
      match: entry,
      score,
      nutrition,
    };
  }
  
  // Step 4: No reliable nutrition available
  console.log(`[foodMatch] No nutrition available for: "${aiFoodName}"`);
  return {
    normalizedName: normalized,
    match: null,
    score: 0,
    nutrition: {
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      source: 'unavailable',
      confidence: 0,
      details: `No nutrition data available for "${aiFoodName}". Please search manually or enter nutrition.`,
    },
  };
}

// Export the database for testing
export { FOOD_DATABASE };