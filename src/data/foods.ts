/**
 * Food Database — Comprehensive nutrition data spanning global cuisines.
 * Values are per typical serving size. Values consistent with USDA/IFCT published data.
 * Import with: import { searchFoods, FOOD_DATABASE } from '@/data/foods'
 *
 * Search is a fast deterministic fuzzy match against name/keywords.
 * Returns all foods where any keyword or name token partially matches the query.
 */

// ---------------------------------------------------------------------------
// Indian regional foods
// ---------------------------------------------------------------------------
const INDIAN = [
  // Breads / wheat-based
  { keywords: ['roti', 'chapati', 'phulka', 'whole wheat flatbread'], name: 'Roti', serving: '1 medium roti (40g)', calories: 100, protein: 3, carbs: 18, fat: 2 },
  { keywords: ['naan'], name: 'Naan', serving: '1 medium naan (140g)', calories: 260, protein: 8, carbs: 45, fat: 6 },
  { keywords: ['paratha'], name: 'Paratha', serving: '1 paratha (100g)', calories: 250, protein: 5, carbs: 30, fat: 10 },

  // Rice / grains
  { keywords: ['rice', 'steamed rice', 'white rice'], name: 'White Rice', serving: '1 cup cooked (158g)', calories: 205, protein: 4.3, carbs: 45, fat: 0.4 },
  { keywords: ['biryani'], name: 'Chicken Biryani', serving: '1 plate (250g)', calories: 385, protein: 15, carbs: 50, fat: 14 },
  { keywords: ['pulao', 'pilaf'], name: 'Veg Pulao', serving: '1 cup (150g)', calories: 230, protein: 4, carbs: 38, fat: 8 },

  // Lentils / pulses
  { keywords: ['dal', 'tadka dal', 'sambhar'], name: 'Dal', serving: '1 bowl (150g)', calories: 180, protein: 6, carbs: 30, fat: 5 },
  { keywords: ['rajma'], name: 'Rajma Masala', serving: '1 bowl (150g)', calories: 220, protein: 8, carbs: 30, fat: 10 },
  { keywords: ['chana masala'], name: 'Chana Masala', serving: '1 bowl (150g)', calories: 210, protein: 8, carbs: 30, fat: 8 },

  // Curries
  { keywords: ['butter chicken', 'murgh makhani'], name: 'Butter Chicken', serving: '1 plate (300g)', calories: 420, protein: 25, carbs: 12, fat: 30 },
  { keywords: ['chicken curry', 'indian chicken curry', 'curry chicken'], name: 'Chicken Curry', serving: '1 bowl (250g)', calories: 350, protein: 28, carbs: 10, fat: 22 },
  { keywords: ['paneer tikka masala'], name: 'Paneer Tikka Masala', serving: '1 plate (300g)', calories: 480, protein: 20, carbs: 15, fat: 35 },
  { keywords: ['paneer curry', 'paneer masala', 'paneer dish'], name: 'Paneer Curry', serving: '1 bowl (250g)', calories: 400, protein: 16, carbs: 14, fat: 30 },
  { keywords: ['kadhai chicken'], name: 'Kadhai Chicken', serving: '1 plate (300g)', calories: 380, protein: 25, carbs: 8, fat: 22 },
  { keywords: ['palak paneer'], name: 'Palak Paneer', serving: '1 plate (300g)', calories: 320, protein: 12, carbs: 18, fat: 20 },

  // Snacks / street foods
  { keywords: ['samosas', 'samosa'], name: 'Samosas', serving: '2 small (80g)', calories: 120, protein: 2, carbs: 14, fat: 5 },
  { keywords: ['pav bhaji'], name: 'Pav Bhaji', serving: '1 plate (250g)', calories: 420, protein: 8, carbs: 55, fat: 18 },
  { keywords: ['dosa'], name: 'Dosa', serving: '1 large (80g)', calories: 160, protein: 4, carbs: 30, fat: 3 },
  { keywords: ['idli'], name: 'Idli', serving: '2 idlis (120g)', calories: 140, protein: 4, carbs: 28, fat: 2 },
  { keywords: ['vada'], name: 'Vada', serving: '2 vadas (80g)', calories: 130, protein: 3, carbs: 15, fat: 4 },
  { keywords: ['bhel puri'], name: 'Bhel Puri', serving: '1 bowl (150g)', calories: 120, protein: 2, carbs: 20, fat: 3 },
  { keywords: ['pani puri'], name: 'Pani Puri', serving: '6 pieces (100g)', calories: 100, protein: 2, carbs: 15, fat: 2 },
  { keywords: ['pakoora'], name: 'Pakora', serving: '2 pieces (60g)', calories: 110, protein: 2, carbs: 12, fat: 5 },

  // Sweets / desserts
  { keywords: ['gulab jamun'], name: 'Gulab Jamun', serving: '2 pieces (80g)', calories: 150, protein: 2, carbs: 28, fat: 7 },
  { keywords: ['jalebi'], name: 'Jalebi', serving: '2 pieces (60g)', calories: 140, protein: 1, carbs: 30, fat: 3 },
  { keywords: ['rasgulla'], name: 'Rasgulla', serving: '2 pieces (80g)', calories: 130, protein: 1, carbs: 25, fat: 4 },
  { keywords: ['kheer', 'rice kheer'], name: 'Rice Kheer', serving: '1 bowl (150g)', calories: 220, protein: 4, carbs: 35, fat: 7 },

  // Drinks
  { keywords: ['lassi', 'salted lassi'], name: 'Salted Lassi', serving: '1 glass (200ml)', calories: 120, protein: 5, carbs: 6, fat: 5 },
  { keywords: ['sweet lassi'], name: 'Sweet Lassi', serving: '1 glass (200ml)', calories: 180, protein: 5, carbs: 8, fat: 6 },
  { keywords: ['masala chai'], name: 'Masala Chai', serving: '1 cup (150ml)', calories: 70, protein: 2, carbs: 8, fat: 3 },
  { keywords: ['coffee', 'black coffee'], name: 'Black Coffee', serving: '1 cup (120ml)', calories: 5, protein: 0, carbs: 0, fat: 0 },
  { keywords: ['tea'], name: 'Tea', serving: '1 cup (150ml)', calories: 3, protein: 0.1, carbs: 0.2, fat: 0.1 },
];

// ---------------------------------------------------------------------------
// Basic ingredients (for ingredient-based nutrition calculation)
// ---------------------------------------------------------------------------
const BASIC_INGREDIENTS = [
  { keywords: ['chickpea', 'chickpeas', 'garbanzo', 'bengal gram', 'chana'], name: 'Chickpeas (cooked)', serving: '100g', calories: 164, protein: 8.9, carbs: 27.4, fat: 2.6 },
  { keywords: ['cucumber', 'cucumbers'], name: 'Cucumber', serving: '100g', calories: 15, protein: 0.7, carbs: 3.6, fat: 0.1 },
  { keywords: ['onion', 'onions'], name: 'Onion', serving: '100g', calories: 40, protein: 1.1, carbs: 9.3, fat: 0.1 },
  { keywords: ['tomato', 'tomatoes'], name: 'Tomato', serving: '100g', calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2 },
  { keywords: ['paneer', 'cottage cheese', 'indian cheese'], name: 'Paneer', serving: '100g', calories: 265, protein: 18.3, carbs: 6, fat: 20.8 },
  { keywords: ['oil', 'vegetable oil', 'cooking oil', 'olive oil', 'ghee'], name: 'Cooking Oil', serving: '10g', calories: 90, protein: 0, carbs: 0, fat: 10 },
  { keywords: ['chicken', 'chicken breast', 'chicken thigh', 'chicken meat'], name: 'Chicken (cooked)', serving: '100g', calories: 165, protein: 31, carbs: 0, fat: 3.6 },
  { keywords: ['rice', 'white rice', 'steamed rice', 'boiled rice', 'cooked rice'], name: 'White Rice (cooked)', serving: '100g', calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { keywords: ['yogurt', 'curd', 'dahi', 'plain yogurt'], name: 'Plain Yogurt', serving: '100g', calories: 59, protein: 10, carbs: 3.6, fat: 0.4 },
  { keywords: ['spices', 'spice mix', 'curry powder', 'garam masala', 'ground spices'], name: 'Spices (mixed)', serving: '10g', calories: 30, protein: 1, carbs: 6, fat: 1 },
  { keywords: ['lettuce', 'salad greens', 'greens'], name: 'Lettuce', serving: '100g', calories: 15, protein: 1.4, carbs: 2.9, fat: 0.2 },
  { keywords: ['mayonnaise', 'mayo'], name: 'Mayonnaise', serving: '15g', calories: 100, protein: 0.2, carbs: 0.1, fat: 11 },
  { keywords: ['egg', 'eggs', 'boiled egg'], name: 'Boiled Egg', serving: '1 large (50g)', calories: 78, protein: 6.3, carbs: 0.6, fat: 5.3 },
  { keywords: ['tuna', 'canned tuna'], name: 'Canned Tuna', serving: '100g', calories: 116, protein: 25.5, carbs: 0, fat: 0.8 },
  { keywords: ['celery'], name: 'Celery', serving: '100g', calories: 16, protein: 0.7, carbs: 3, fat: 0.2 },
  { keywords: ['carrot', 'carrots'], name: 'Carrot', serving: '100g', calories: 41, protein: 0.9, carbs: 9.6, fat: 0.2 },
  { keywords: ['pea', 'peas', 'green peas'], name: 'Green Peas', serving: '100g', calories: 81, protein: 5.4, carbs: 14.5, fat: 0.4 },
  { keywords: ['tortilla', 'flour tortilla', 'wheat tortilla'], name: 'Flour Tortilla', serving: '1 medium (50g)', calories: 150, protein: 4, carbs: 25, fat: 4 },
  { keywords: ['burger bun', 'hamburger bun'], name: 'Burger Bun', serving: '1 bun (60g)', calories: 160, protein: 5, carbs: 30, fat: 2 },
  { keywords: ['beef patty', 'hamburger patty', 'ground beef patty'], name: 'Beef Patty', serving: '100g', calories: 250, protein: 17, carbs: 0, fat: 20 },
  { keywords: ['cheese', 'cheddar cheese', 'american cheese'], name: 'Cheese Slice', serving: '1 slice (20g)', calories: 70, protein: 4, carbs: 1, fat: 6 },
  { keywords: ['pizza base', 'pizza dough', 'pizza crust'], name: 'Pizza Base', serving: '100g', calories: 260, protein: 8, carbs: 50, fat: 4 },
  { keywords: ['tomato sauce', 'marinara', 'pizza sauce'], name: 'Tomato Sauce', serving: '100g', calories: 29, protein: 1.3, carbs: 6.7, fat: 0.2 },
  { keywords: ['topping', 'pizza topping', 'pepperoni', 'mushrooms'], name: 'Pizza Toppings (mixed)', serving: '50g', calories: 120, protein: 5, carbs: 2, fat: 10 },
  { keywords: ['cream', 'heavy cream', 'fresh cream'], name: 'Heavy Cream', serving: '30ml', calories: 100, protein: 0.7, carbs: 0.8, fat: 11 },
  { keywords: ['butter', 'salted butter', 'unsalted butter'], name: 'Butter', serving: '10g', calories: 72, protein: 0.1, carbs: 0, fat: 8.1 },
  { keywords: ['bread', 'sandwich bread', 'white bread', 'wheat bread'], name: 'Bread Slice', serving: '1 slice (30g)', calories: 80, protein: 3, carbs: 15, fat: 1 },
  { keywords: ['vegetable', 'mixed vegetables', 'veggies'], name: 'Mixed Vegetables', serving: '100g', calories: 65, protein: 2.5, carbs: 13, fat: 0.5 },
  { keywords: ['toast', 'bread toast', 'plain toast', 'white toast', 'wheat toast'], name: 'Toast (plain)', serving: '1 slice (30g)', calories: 80, protein: 3, carbs: 15, fat: 1 },
  { keywords: ['jam', 'fruit jam', 'strawberry jam', 'raspberry jam', 'preserve', 'marmalade'], name: 'Fruit Jam', serving: '1 tbsp (20g)', calories: 56, protein: 0.1, carbs: 13.8, fat: 0 },
];

// ---------------------------------------------------------------------------
// American / Western foods
// ---------------------------------------------------------------------------
const AMERICAN = [
  // Burgers / sandwiches
  { keywords: ['cheeseburger', 'burger', 'beef burger'], name: 'Cheeseburger', serving: '1 medium (120g)', calories: 300, protein: 15, carbs: 30, fat: 12 },
  { keywords: ['hamburger', 'burger patty sandwich'], name: 'Hamburger', serving: '1 medium (100g)', calories: 250, protein: 12, carbs: 28, fat: 10 },
  { keywords: ['chicken sandwich'], name: 'Chicken Sandwich', serving: '1 sandwich (130g)', calories: 350, protein: 22, carbs: 35, fat: 15 },
  { keywords: ['blt sandwich'], name: 'BLT Sandwich', serving: '1 sandwich (120g)', calories: 320, protein: 12, carbs: 28, fat: 20 },
  { keywords: ['french fries', 'fries', 'chips'], name: 'French Fries', serving: '1 medium serving (117g)', calories: 365, protein: 4, carbs: 48, fat: 17 },

  // Pizza
  { keywords: ['margherita pizza', 'pizza margherita'], name: 'Margherita Pizza', serving: '1 slice (80g)', calories: 180, protein: 6, carbs: 20, fat: 8 },
  { keywords: ['pepperoni pizza'], name: 'Pepperoni Pizza', serving: '1 slice (80g)', calories: 220, protein: 7, carbs: 22, fat: 10 },
  { keywords: ['hawaiian pizza'], name: 'Hawaiian Pizza', serving: '1 slice (80g)', calories: 210, protein: 6, carbs: 22, fat: 10 },

  // Salads
  { keywords: ['caesar salad'], name: 'Caesar Salad', serving: '1 large bowl (150g)', calories: 250, protein: 5, carbs: 15, fat: 20 },
  { keywords: ['garden salad'], name: 'Garden Salad', serving: '1 large bowl (150g)', calories: 120, protein: 2, carbs: 8, fat: 8 },
  { keywords: ['chef salad'], name: 'Chef Salad', serving: '1 large bowl (180g)', calories: 300, protein: 20, carbs: 12, fat: 22 },

  // Pasta
  { keywords: ['spaghetti bolognese'], name: 'Spaghetti Bolognese', serving: '1 plate (300g)', calories: 420, protein: 18, carbs: 52, fat: 14 },
  { keywords: ['creamy alfredo pasta'], name: 'Fettuccine Alfredo', serving: '1 plate (300g)', calories: 520, protein: 14, carbs: 60, fat: 25 },
  // Steak / meat
  { keywords: ['ribeye steak'], name: 'Ribeye Steak', serving: '150g cooked', calories: 350, protein: 35, carbs: 0, fat: 25 },
  { keywords: ['grilled chicken breast'], name: 'Grilled Chicken Breast', serving: '150g', calories: 230, protein: 35, carbs: 0, fat: 5 },
  { keywords: ['meatloaf'], name: 'Meatloaf', serving: '1 slice (150g)', calories: 320, protein: 22, carbs: 18, fat: 20 },

  // Breakfast
  { keywords: ['eggs benedict'], name: 'Eggs Benedict', serving: '2 eggs + holandaise (200g)', calories: 350, protein: 20, carbs: 22, fat: 22 },
  { keywords: ['avocado toast'], name: 'Avocado Toast', serving: '1 slice (80g avocado + toast)', calories: 320, protein: 8, carbs: 30, fat: 20 },
  { keywords: ['protein pancakes'], name: 'Protein Pancakes', serving: '2 pancakes (100g)', calories: 220, protein: 20, carbs: 25, fat: 8 },

  // Drinks
  { keywords: ['cola'], name: 'Cola (canned)', serving: '1 can (330ml)', calories: 139, protein: 0, carbs: 35, fat: 0 },
  { keywords: ['lemonade'], name: 'Lemonade', serving: '1 glass (250ml)', calories: 100, protein: 0, carbs: 25, fat: 0 },
  { keywords: ['beer'], name: 'Beer (regular)', serving: '1 can (330ml)', calories: 150, protein: 1.5, carbs: 13, fat: 0 },
];

// ---------------------------------------------------------------------------
// European / International foods
// ---------------------------------------------------------------------------
const EUROPEAN = [
  // Italian
  { keywords: ['spaghetti'], name: 'Spaghetti with Tomato Sauce', serving: '1 plate (300g)', calories: 320, protein: 12, carbs: 45, fat: 10 },
  { keywords: ['lasagna'], name: 'Lasagna', serving: '1 slice (250g)', calories: 380, protein: 20, carbs: 32, fat: 18 },
  { keywords: ['risotto'], name: 'Mushroom Risotto', serving: '1 plate (250g)', calories: 350, protein: 10, carbs: 50, fat: 12 },
  { keywords: ['tiramisu'], name: 'Tiramisu', serving: '1 slice (100g)', calories: 320, protein: 6, carbs: 28, fat: 22 },

  // Mexican
  { keywords: ['tacos'], name: 'Tacos (2 pc)', serving: '2 tacos (120g)', calories: 220, protein: 10, carbs: 24, fat: 10 },
  { keywords: ['burrito'], name: 'Burrito', serving: '1 large burrito (300g)', calories: 520, protein: 20, carbs: 60, fat: 20 },
  { keywords: ['enchiladas'], name: 'Enchiladas (2 pc)', serving: '2 enchiladas (200g)', calories: 380, protein: 18, carbs: 38, fat: 16 },

  // French
  { keywords: ['croissant'], name: 'Croissant', serving: '1 piece (50g)', calories: 230, protein: 4, carbs: 20, fat: 12 },
  { keywords: ['coq au vin'], name: 'Coq au Vin', serving: '1 plate (300g)', calories: 420, protein: 25, carbs: 15, fat: 28 },

  // General / International
  { keywords: ['sushi roll'], name: 'Sushi Roll', serving: '1 roll (80g)', calories: 140, protein: 5, carbs: 22, fat: 6 },
  { keywords: ['ramen'], name: 'Instant Ramen', serving: '1 pack (70g dry)', calories: 350, protein: 7, carbs: 55, fat: 14 },
  { keywords: ['pad thai'], name: 'Pad Thai', serving: '1 plate (200g)', calories: 450, protein: 10, carbs: 60, fat: 18 },
];

// ---------------------------------------------------------------------------
// Fast food / chain restaurants
// ---------------------------------------------------------------------------
const FAST_FOOD = [
  { keywords: ['mcdonalds', 'big mac'], name: 'Big Mac Meal', serving: '1 meal (350g)', calories: 850, protein: 28, carbs: 95, fat: 38 },
  { keywords: ['kfc', 'fried chicken meal'], name: 'KFC Chicken Meal', serving: '1 meal (350g)', calories: 680, protein: 22, carbs: 52, fat: 40 },
  { keywords: ['whopper'], name: 'Burger King Whopper Meal', serving: '1 meal (360g)', calories: 860, protein: 29, carbs: 95, fat: 39 },
  { keywords: ['subway', 'footlong'], name: 'Subway Footlong Sub', serving: '1 sub (300g)', calories: 600, protein: 24, carbs: 72, fat: 22 },
  { keywords: ['chick fil a'], name: 'Chick-fil-A Sandwich', serving: '1 sandwich (130g)', calories: 440, protein: 28, carbs: 40, fat: 18 },
];

// ---------------------------------------------------------------------------
// Expanded coverage: breakfast staples, produce, seafood, Indian classics,
// packaged foods, protein supplements and more restaurant meals.
// Values approximate USDA / IFCT published data per stated serving.
// ---------------------------------------------------------------------------
const EXTRA_FOODS = [
  // Breakfast / grains
  { keywords: ['oats', 'oatmeal', 'rolled oats', 'porridge'], name: 'Oatmeal (cooked)', serving: '1 cup (234g)', calories: 154, protein: 6, carbs: 27, fat: 3.2 },
  { keywords: ['muesli', 'granola'], name: 'Granola', serving: '1/2 cup (60g)', calories: 250, protein: 6, carbs: 38, fat: 10 },
  { keywords: ['brown rice'], name: 'Brown Rice (cooked)', serving: '1 cup (195g)', calories: 218, protein: 4.5, carbs: 46, fat: 1.6 },
  { keywords: ['quinoa'], name: 'Quinoa (cooked)', serving: '1 cup (185g)', calories: 222, protein: 8, carbs: 39, fat: 3.6 },
  { keywords: ['whole wheat bread', 'wholemeal bread'], name: 'Whole Wheat Bread', serving: '1 slice (32g)', calories: 80, protein: 4, carbs: 14, fat: 1.1 },
  { keywords: ['white bread', 'sandwich bread'], name: 'White Bread', serving: '1 slice (28g)', calories: 75, protein: 2.5, carbs: 14, fat: 1 },
  { keywords: ['bagel'], name: 'Bagel (plain)', serving: '1 medium (98g)', calories: 250, protein: 10, carbs: 49, fat: 1.5 },
  { keywords: ['corn flakes', 'breakfast cereal'], name: 'Corn Flakes', serving: '1 bowl (30g)', calories: 113, protein: 2, carbs: 25, fat: 0.2 },
  { keywords: ['pancakes', 'pancake'], name: 'Pancakes', serving: '2 medium (100g)', calories: 210, protein: 6, carbs: 36, fat: 5 },
  { keywords: ['upma', 'rava upma'], name: 'Upma', serving: '1 bowl (200g)', calories: 250, protein: 6, carbs: 38, fat: 9 },
  { keywords: ['poha', 'flattened rice'], name: 'Poha', serving: '1 bowl (200g)', calories: 270, protein: 5, carbs: 45, fat: 8 },
  { keywords: ['uttapam', 'uthappam'], name: 'Uttapam', serving: '1 piece (100g)', calories: 180, protein: 5, carbs: 30, fat: 5 },

  // Dairy / protein supplements
  { keywords: ['greek yogurt', 'hung curd', 'thick yogurt'], name: 'Greek Yogurt (plain)', serving: '170g container', calories: 100, protein: 17, carbs: 6, fat: 0.7 },
  { keywords: ['whey protein', 'protein shake', 'whey'], name: 'Whey Protein Powder', serving: '1 scoop (30g)', calories: 120, protein: 24, carbs: 3, fat: 1.5 },
  { keywords: ['protein bar'], name: 'Protein Bar', serving: '1 bar (60g)', calories: 220, protein: 20, carbs: 22, fat: 7 },
  { keywords: ['milk', 'whole milk'], name: 'Milk (whole)', serving: '1 glass (240ml)', calories: 150, protein: 8, carbs: 12, fat: 8 },
  { keywords: ['skim milk', 'toned milk'], name: 'Milk (toned)', serving: '1 glass (240ml)', calories: 110, protein: 8, carbs: 12, fat: 2.5 },
  { keywords: ['soy milk', 'soymilk'], name: 'Soy Milk', serving: '1 glass (240ml)', calories: 105, protein: 8, carbs: 12, fat: 3.5 },
  { keywords: ['curd', 'plain curd'], name: 'Curd (plain)', serving: '1 bowl (150g)', calories: 98, protein: 5, carbs: 7, fat: 5 },
  { keywords: ['cottage cheese'], name: 'Cottage Cheese (low fat)', serving: '1 cup (226g)', calories: 163, protein: 28, carbs: 6, fat: 2.3 },
  { keywords: ['tofu', 'soya paneer'], name: 'Tofu (firm)', serving: '100g', calories: 144, protein: 17, carbs: 2.8, fat: 8.7 },
  { keywords: ['soya chunks', 'soya nuggets'], name: 'Soya Chunks (cooked)', serving: '1 cup (100g)', calories: 170, protein: 25, carbs: 8, fat: 2 },

  // Fruits
  { keywords: ['banana'], name: 'Banana', serving: '1 medium (118g)', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
  { keywords: ['apple'], name: 'Apple', serving: '1 medium (182g)', calories: 95, protein: 0.5, carbs: 25, fat: 0.3 },
  { keywords: ['mango'], name: 'Mango', serving: '1 medium (200g)', calories: 135, protein: 1, carbs: 34, fat: 0.6 },
  { keywords: ['orange'], name: 'Orange', serving: '1 medium (140g)', calories: 65, protein: 1.2, carbs: 16, fat: 0.2 },
  { keywords: ['grapes'], name: 'Grapes', serving: '1 cup (151g)', calories: 104, protein: 1.1, carbs: 27, fat: 0.2 },
  { keywords: ['watermelon'], name: 'Watermelon', serving: '1 cup diced (152g)', calories: 46, protein: 0.9, carbs: 11.5, fat: 0.2 },
  { keywords: ['papaya'], name: 'Papaya', serving: '1 cup diced (145g)', calories: 55, protein: 0.9, carbs: 14, fat: 0.3 },
  { keywords: ['guava'], name: 'Guava', serving: '1 medium (100g)', calories: 68, protein: 2.6, carbs: 14, fat: 1 },
  { keywords: ['pomegranate'], name: 'Pomegranate', serving: '1 cup arils (174g)', calories: 144, protein: 2.9, carbs: 33, fat: 2 },
  { keywords: ['strawberry', 'strawberries'], name: 'Strawberries', serving: '1 cup (144g)', calories: 46, protein: 1, carbs: 11, fat: 0.4 },
  { keywords: ['blueberry', 'blueberries'], name: 'Blueberries', serving: '1 cup (148g)', calories: 84, protein: 1.1, carbs: 21, fat: 0.5 },
  { keywords: ['avocado'], name: 'Avocado', serving: '1/2 medium (100g)', calories: 160, protein: 2, carbs: 8.5, fat: 15 },
  { keywords: ['pineapple'], name: 'Pineapple', serving: '1 cup diced (165g)', calories: 83, protein: 0.9, carbs: 22, fat: 0.2 },
  { keywords: ['muskmelon', 'cantaloupe'], name: 'Cantaloupe', serving: '1 cup diced (160g)', calories: 54, protein: 1.3, carbs: 13, fat: 0.3 },

  // Vegetables
  { keywords: ['spinach', 'palak'], name: 'Spinach', serving: '1 cup raw (30g)', calories: 7, protein: 0.9, carbs: 1.1, fat: 0.1 },
  { keywords: ['broccoli'], name: 'Broccoli (steamed)', serving: '1 cup (156g)', calories: 55, protein: 4.5, carbs: 11, fat: 0.6 },
  { keywords: ['potato', 'boiled potato'], name: 'Boiled Potato', serving: '1 medium (173g)', calories: 160, protein: 4.3, carbs: 37, fat: 0.2 },
  { keywords: ['sweet potato'], name: 'Sweet Potato (baked)', serving: '1 medium (114g)', calories: 103, protein: 2.3, carbs: 24, fat: 0.2 },
  { keywords: ['corn', 'sweet corn'], name: 'Sweet Corn', serving: '1 cup (164g)', calories: 143, protein: 5.4, carbs: 31, fat: 2.2 },
  { keywords: ['bell pepper', 'capsicum'], name: 'Bell Pepper', serving: '1 medium (119g)', calories: 31, protein: 1.2, carbs: 7, fat: 0.3 },
  { keywords: ['cauliflower', 'gobi'], name: 'Cauliflower', serving: '1 cup (107g)', calories: 27, protein: 2, carbs: 5.3, fat: 0.3 },
  { keywords: ['okra', 'bhindi'], name: 'Okra (cooked)', serving: '1 cup (100g)', calories: 35, protein: 2, carbs: 7, fat: 0.2 },

  // Nuts, seeds, spreads
  { keywords: ['peanut butter'], name: 'Peanut Butter', serving: '2 tbsp (32g)', calories: 190, protein: 8, carbs: 6, fat: 16 },
  { keywords: ['almonds', 'almond'], name: 'Almonds', serving: '1 oz (28g)', calories: 164, protein: 6, carbs: 6, fat: 14 },
  { keywords: ['walnuts', 'walnut'], name: 'Walnuts', serving: '1 oz (28g)', calories: 185, protein: 4.3, carbs: 3.9, fat: 18.5 },
  { keywords: ['peanuts'], name: 'Peanuts', serving: '1 oz (28g)', calories: 161, protein: 7.3, carbs: 4.6, fat: 14 },
  { keywords: ['chia seeds'], name: 'Chia Seeds', serving: '2 tbsp (24g)', calories: 138, protein: 4.7, carbs: 12, fat: 8.7 },
  { keywords: ['hummus'], name: 'Hummus', serving: '2 tbsp (30g)', calories: 70, protein: 2, carbs: 6, fat: 5 },

  // Seafood
  { keywords: ['salmon', 'grilled salmon'], name: 'Salmon (cooked)', serving: '100g', calories: 208, protein: 20, carbs: 0, fat: 13 },
  { keywords: ['shrimp', 'prawns'], name: 'Shrimp (cooked)', serving: '100g', calories: 99, protein: 24, carbs: 0.2, fat: 0.3 },
  { keywords: ['fish curry', 'indian fish curry'], name: 'Fish Curry', serving: '1 bowl (250g)', calories: 240, protein: 22, carbs: 8, fat: 13 },
  { keywords: ['grilled fish'], name: 'Grilled Fish', serving: '100g', calories: 130, protein: 24, carbs: 0, fat: 3 },
  { keywords: ['mackerel'], name: 'Mackerel (cooked)', serving: '100g', calories: 205, protein: 19, carbs: 0, fat: 14 },
  { keywords: ['sardines'], name: 'Sardines (canned)', serving: '100g', calories: 208, protein: 25, carbs: 0, fat: 11 },

  // More Indian classics
  { keywords: ['paneer tikka'], name: 'Paneer Tikka', serving: '6 pieces (150g)', calories: 320, protein: 20, carbs: 10, fat: 22 },
  { keywords: ['paneer butter masala'], name: 'Paneer Butter Masala', serving: '1 bowl (250g)', calories: 430, protein: 16, carbs: 20, fat: 32 },
  { keywords: ['aloo paratha'], name: 'Aloo Paratha', serving: '1 paratha (120g)', calories: 300, protein: 7, carbs: 40, fat: 12 },
  { keywords: ['chole bhature'], name: 'Chole Bhature', serving: '1 plate (300g)', calories: 650, protein: 16, carbs: 75, fat: 30 },
  { keywords: ['chicken tikka'], name: 'Chicken Tikka', serving: '6 pieces (150g)', calories: 270, protein: 32, carbs: 4, fat: 13 },
  { keywords: ['tandoori chicken'], name: 'Tandoori Chicken', serving: '1/2 chicken (250g)', calories: 420, protein: 45, carbs: 6, fat: 23 },
  { keywords: ['egg curry'], name: 'Egg Curry', serving: '1 bowl (250g)', calories: 280, protein: 14, carbs: 10, fat: 20 },
  { keywords: ['egg bhurji', 'scrambled eggs'], name: 'Scrambled Eggs', serving: '2 eggs (150g)', calories: 210, protein: 14, carbs: 2, fat: 16 },
  { keywords: ['mutton curry', 'lamb curry'], name: 'Mutton Curry', serving: '1 bowl (250g)', calories: 400, protein: 28, carbs: 8, fat: 28 },
  { keywords: ['vada pav'], name: 'Vada Pav', serving: '1 piece (130g)', calories: 290, protein: 7, carbs: 38, fat: 12 },
  { keywords: ['dosa', 'masala dosa'], name: 'Masala Dosa', serving: '1 dosa (150g)', calories: 320, protein: 7, carbs: 48, fat: 11 },
  { keywords: ['idli sambar'], name: 'Idli Sambar', serving: '2 idlis with sambar (200g)', calories: 220, protein: 8, carbs: 40, fat: 4 },
  { keywords: ['khichdi'], name: 'Khichdi', serving: '1 bowl (250g)', calories: 300, protein: 11, carbs: 48, fat: 6 },
  { keywords: ['curd rice'], name: 'Curd Rice', serving: '1 bowl (250g)', calories: 290, protein: 9, carbs: 45, fat: 8 },
  { keywords: ['gobi manchurian'], name: 'Gobi Manchurian', serving: '1 plate (200g)', calories: 320, protein: 7, carbs: 38, fat: 16 },
  { keywords: ['momos', 'dumplings'], name: 'Momos (6 pcs)', serving: '6 pieces (180g)', calories: 300, protein: 12, carbs: 42, fat: 9 },
  { keywords: ['fried rice'], name: 'Vegetable Fried Rice', serving: '1 plate (250g)', calories: 380, protein: 9, carbs: 58, fat: 12 },
  { keywords: ['hakka noodles', 'chowmein', 'chow mein'], name: 'Hakka Noodles', serving: '1 plate (250g)', calories: 400, protein: 10, carbs: 60, fat: 14 },

  // Packaged foods & snacks
  { keywords: ['biscuit', 'cookie', 'cookies'], name: 'Biscuits (2 pcs)', serving: '2 biscuits (25g)', calories: 120, protein: 2, carbs: 16, fat: 5 },
  { keywords: ['chocolate', 'dark chocolate'], name: 'Dark Chocolate', serving: '2 squares (20g)', calories: 120, protein: 1.5, carbs: 10, fat: 8 },
  { keywords: ['potato chips', 'crisps'], name: 'Potato Chips', serving: '1 small bag (30g)', calories: 160, protein: 2, carbs: 15, fat: 10 },
  { keywords: ['instant noodles', 'maggi'], name: 'Instant Noodles', serving: '1 pack (70g)', calories: 320, protein: 7, carbs: 44, fat: 13 },
  { keywords: ['ice cream'], name: 'Ice Cream (vanilla)', serving: '1/2 cup (66g)', calories: 137, protein: 2.3, carbs: 16, fat: 7 },
  { keywords: ['cake', 'chocolate cake'], name: 'Chocolate Cake', serving: '1 slice (80g)', calories: 300, protein: 4, carbs: 40, fat: 14 },
  { keywords: ['brownie'], name: 'Brownie', serving: '1 piece (60g)', calories: 240, protein: 3, carbs: 30, fat: 12 },
  { keywords: ['soft drink', 'soda', 'coke', 'pepsi'], name: 'Soft Drink (can)', serving: '1 can (330ml)', calories: 140, protein: 0, carbs: 35, fat: 0 },
  { keywords: ['orange juice'], name: 'Orange Juice', serving: '1 cup (250ml)', calories: 112, protein: 1.7, carbs: 26, fat: 0.5 },
  { keywords: ['sweet corn soup', 'soup'], name: 'Vegetable Soup', serving: '1 bowl (250ml)', calories: 100, protein: 3, carbs: 15, fat: 3 },

  // Restaurant meals
  { keywords: ['shawarma'], name: 'Chicken Shawarma', serving: '1 wrap (220g)', calories: 430, protein: 26, carbs: 42, fat: 17 },
  { keywords: ['falafel'], name: 'Falafel (4 pcs)', serving: '4 pieces (120g)', calories: 330, protein: 13, carbs: 32, fat: 18 },
  { keywords: ['chicken wings'], name: 'Chicken Wings (6 pcs)', serving: '6 pieces (180g)', calories: 430, protein: 30, carbs: 8, fat: 30 },
  { keywords: ['chicken nuggets'], name: 'Chicken Nuggets (6 pcs)', serving: '6 pieces (100g)', calories: 280, protein: 14, carbs: 16, fat: 18 },
  { keywords: ['hot dog'], name: 'Hot Dog', serving: '1 hot dog (120g)', calories: 290, protein: 11, carbs: 24, fat: 16 },
  { keywords: ['cheese pizza', 'pizza slice'], name: 'Cheese Pizza', serving: '1 slice (100g)', calories: 270, protein: 11, carbs: 30, fat: 11 },
  { keywords: ['chicken shorba', 'clear soup'], name: 'Chicken Clear Soup', serving: '1 bowl (250ml)', calories: 90, protein: 10, carbs: 4, fat: 3 },
  { keywords: ['raita', 'cucumber raita', 'onion raita', 'boondi raita', 'curd raita', 'yogurt dip'], name: 'Raita', serving: '1 bowl (150g)', calories: 90, protein: 4.5, carbs: 8, fat: 4.5 },
  { keywords: ['mixed curry', 'vegetable curry', 'mix veg curry', 'curry'], name: 'Mixed Vegetable Curry', serving: '1 bowl (200g)', calories: 220, protein: 6, carbs: 16, fat: 15 },
  { keywords: ['biryani', 'mutton biryani', 'veg biryani'], name: 'Veg Biryani', serving: '1 plate (250g)', calories: 340, protein: 8, carbs: 52, fat: 11 },
];

// ---------------------------------------------------------------------------
// The unified database
// ---------------------------------------------------------------------------
export const FOOD_DATABASE = [
  ...INDIAN,
  ...AMERICAN,
  ...EUROPEAN,
  ...FAST_FOOD,
  ...BASIC_INGREDIENTS,
  ...EXTRA_FOODS,
];

// Convenience alias
export const foods = FOOD_DATABASE;

// ---------------------------------------------------------------------------
// Search: deterministic fuzzy match against every keyword + name token
// ---------------------------------------------------------------------------
/** Levenshtein distance for short typo tolerance in food search. */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = Math.min(
        dp[j] + 1,
        dp[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      prev = temp;
    }
  }
  return dp[n];
}

/** Relevance score for one food against a lowercase query. 0 = no match. */
function scoreFood(food: FoodDBEntry, term: string): number {
  const name = food.name.toLowerCase();
  const keywords = food.keywords.map((k) => k.toLowerCase());
  if (name === term) return 120;
  if (keywords.some((k) => k === term)) return 110;
  if (name.startsWith(term)) return 100;
  const nameWords = name.split(/\s+/);
  if (nameWords.some((w) => w === term)) return 95;
  if (name.includes(term)) return 85;
  if (keywords.some((k) => k.startsWith(term))) return 80;
  if (keywords.some((k) => k.split(/\s+/).some((w) => w === term))) return 75;
  if (keywords.some((k) => k.includes(term))) return 65;
  const tokens = (name + ' ' + keywords.join(' ')).split(/\s+/);
  if (tokens.some((t) => t.startsWith(term))) return 55;
  if (tokens.some((t) => t.includes(term))) return 40;
  // Typo tolerance: "chiken" -> "chicken", "biryni" -> "biryani".
  if (term.length >= 4) {
    const maxDist = term.length >= 6 ? 2 : 1;
    if (tokens.some((t) => t.length >= 4 && Math.abs(t.length - term.length) <= maxDist && editDistance(t, term) <= maxDist)) {
      return 25;
    }
  }
  return 0;
}

export function searchFoods(query: string): typeof FOOD_DATABASE {
  if (!query || query.trim().length === 0) return [];

  const term = query.toLowerCase().trim().replace(/\s+/g, ' ');
  const ranked: { food: FoodDBEntry; score: number; index: number }[] = [];
  FOOD_DATABASE.forEach((food, index) => {
    const score = scoreFood(food, term);
    if (score > 0) ranked.push({ food, score, index });
  });
  // Highest relevance first; keep database order for ties.
  ranked.sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked.map((r) => r.food);
}

// ---------------------------------------------------------------------------
// Exported types for re-use
// ---------------------------------------------------------------------------
export interface FoodDBEntry {
  keywords: string[];
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}
