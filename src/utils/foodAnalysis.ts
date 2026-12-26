/**
 * Food Analysis Service — Production Vision AI Pipeline
 * ---------------------------------------------------------------------------
 * Sends the EXACT image the user captured to the secure backend, which runs a
 * real vision model (Gemini) and resolves nutrition against the verified
 * FOOD_DATABASE. No mock data, no demo mode, no fallback foods.
 *
 * Pipeline:
 *   Expo Camera (takePictureAsync { base64: true })
 *     → this service (base64 data URL as-is; URI is NEVER sent)
 *     → POST /api/analyze-food
 *   Secure backend
 *     → Gemini vision identifies foods + portions from the real pixels
 *     → nutrition looked up in FOOD_DATABASE (AI never invents values)
 *     → structured response
 *   Camera screen
 *     → user reviews / edits portion → Add to Diary
 * ---------------------------------------------------------------------------
 */

import {
  FoodAnalysisResult,
  FoodItem,
  FoodRecognitionResult,
  RecognizedFoodItem,
  ScanMode,
} from '../models';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  FOOD_DATABASE,
  searchFoods,
  type FoodDBEntry,
} from '../data/foods';
import {
  normalizeFoodName,
  findBestDatabaseMatch,
  calculateIngredientNutrition,
  getReferenceGrams,
  type NutritionInfo,
  type IngredientNutrition,
  type NutritionSource,
} from './foodNameMatching';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Backend API endpoint: the secure backend proxy that holds the private key.
// Override with EXPO_PUBLIC_BACKEND_ENDPOINT in .env if needed.
const DEFAULT_BACKEND_PORT = process.env.EXPO_PUBLIC_BACKEND_PORT || '3001';

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function getExpoDevServerHost(): string | null {
  const constants = Constants as unknown as {
    expoConfig?: { hostUri?: string };
    manifest?: { debuggerHost?: string; hostUri?: string };
    manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
  };

  const hostUri =
    constants.expoConfig?.hostUri ||
    constants.manifest?.hostUri ||
    constants.manifest?.debuggerHost ||
    constants.manifest2?.extra?.expoClient?.hostUri;

  if (!hostUri) return null;
  return hostUri.split(':')[0] || null;
}

function isPrivateLanHost(hostname: string): boolean {
  return (
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

export function resolveBackendApiEndpoint(): string {
  const configured = process.env.EXPO_PUBLIC_BACKEND_ENDPOINT?.trim();
  // When the web preview runs on localhost, a LAN IP in .env is often stale
  // (DHCP changes it) or blocked. Use the local server directly on web.
  if (configured && Platform.OS === 'web' && typeof window !== 'undefined') {
    const pageHost = window.location?.hostname;
    if (pageHost === 'localhost' || pageHost === '127.0.0.1') {
      try {
        const parsed = new URL(configured);
        if (isPrivateLanHost(parsed.hostname)) {
          return `http://localhost:${parsed.port || DEFAULT_BACKEND_PORT}`;
        }
      } catch {
        /* fall through to configured value */
      }
    }
  }
  if (configured) {
    const normalized = withoutTrailingSlash(configured);
    // On a physical phone in Expo Go, the LAN IP in .env can go stale when the
    // router assigns a new address. The Metro host is the computer's current
    // address, so reuse it when the configured host is a private LAN address.
    if (Platform.OS !== 'web') {
      const expoHost = getExpoDevServerHost();
      if (expoHost && isPrivateLanHost(expoHost)) {
        // React Native's URL has a read-only hostname, so swap the host with a
        // string match instead of assigning parsed.hostname.
        const match = normalized.match(/^(https?:\/\/)([^/:?#]+)(.*)$/i);
        if (match && isPrivateLanHost(match[2])) {
          return `${match[1]}${expoHost}${match[3]}`;
        }
      }
    }
    return normalized;
  }

  const expoHost = getExpoDevServerHost();
  if (expoHost && expoHost !== 'localhost' && expoHost !== '127.0.0.1') {
    return `http://${expoHost}:${DEFAULT_BACKEND_PORT}`;
  }

  if (Platform.OS === 'android') {
    return `http://10.0.2.2:${DEFAULT_BACKEND_PORT}`;
  }

  return `http://localhost:${DEFAULT_BACKEND_PORT}`;
}

const BACKEND_API_ENDPOINT = resolveBackendApiEndpoint();

// Timeout for AI analysis (ms). The server has a hard 40s budget across all
// vision models; the client stops a little later so the server's friendly
// error arrives first and the user is never stuck on a loading screen.
const AI_TIMEOUT = 55000;
const ANALYSIS_FAILED_MESSAGE = "Couldn't analyze this image. Please try again.";

// ---------------------------------------------------------------------------
// Types for AI Response Schema Validation
// ---------------------------------------------------------------------------

interface VisionAIResponse {
  success?: boolean;
  analysis_id?: string;
  scan_mode?: ScanMode;
  food_detected: boolean;
  confidence?: number;
  needs_confirmation?: boolean;
  warnings?: string[];
  pipeline_mode?: string;
  items?: Array<{
    name: string;
    foodName?: string;
    quantity?: number;
    estimated_grams?: number;
    estimatedGrams?: number;
    confidence?: number;
    dbMatch?: boolean;
    serving?: string;
    servingSize?: string;
    estimatedServing?: string;
    // Enhanced nutrition fields from backend
    calories?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    fibre?: number;
    nutritionSource?: NutritionSource;
    nutritionConfidence?: number;
    nutritionDetails?: string;
    ingredients?: IngredientNutrition[];
    nutritionLookupFailed?: boolean;
    // Portion estimation from the ML pipeline
    weight_range?: { low_g?: number; high_g?: number };
    portion_confidence?: number;
    portion_confidence_label?: 'low' | 'medium' | 'high';
    scale_source?: string;
    scale_basis?: string;
    standard_portions?: { small_g?: number; medium_g?: number; large_g?: number };
    cooking_method?: string | null;
  }>;
  message?: string;
  image_type?: 'food' | 'non_food' | 'unclear';
  nutrition_available?: boolean;
  total?: { calorie_range?: { low?: number; high?: number } };
  error?: string;
}

export interface AnalyzeFoodOptions {
  scanMode?: ScanMode;
  /** Extra views for Precision scan (base64 data URLs, same meal). */
  extraImages?: string[];
  /** Kitchen-scale weight for Exact mode. */
  measuredGrams?: number;
  referenceObject?: { type: string; width_cm?: number; bbox?: number[] };
  arMeasurement?: { length_cm?: number; width_cm?: number; height_cm?: number; volume_ml?: number };
  /** Abort this request when the user cancels or leaves the screen. */
  signal?: AbortSignal;
}

// ---------------------------------------------------------------------------
// Image payload handling
// ---------------------------------------------------------------------------

/**
 * Normalizes the captured image into a base64 data URL.
 *
 * CRITICAL: we only ever send the camera's own base64 payload. If a base64
 * payload is missing (camera permission quirks, picker edge cases, etc.) we
 * THROW instead of silently uploading a file:// URI — the backend cannot
 * open device URIs, and sending one would make the request analyze the
 * wrong thing or nothing at all.
 */
export function assertImageBase64(imageData: string | null | undefined): string {
  if (!imageData || imageData.trim().length === 0) {
    throw new Error('Could not read the image for analysis. Please retake the photo.');
  }

  const isDataUrl = /^data:image\/[a-zA-Z+]+;base64,/.test(imageData);
  if (isDataUrl) return imageData;

  // Raw base64 (no prefix) is acceptable — the backend handles it.
  const stripped = imageData.replace(/^data:[^;]+;base64,/, '');
  if (stripped.length > 100 && /^[A-Za-z0-9+/=\r\n]+$/.test(stripped.slice(0, 200))) {
    return imageData;
  }

  throw new Error(
    'The captured photo could not be encoded for upload. Please retake the photo.'
  );
}

// ---------------------------------------------------------------------------
// Schema Validation for Backend Response
// ---------------------------------------------------------------------------

/**
 * Validates the backend's vision AI response against a strict schema.
 * This validation happens on the BACKEND too, but we re-validate
 * client-side for defense in depth.
 */
function validateBackendResponse(data: unknown): VisionAIResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Analysis service returned an unreadable response.');
  }

  const obj = data as Record<string, unknown>;

  if (!obj.success) {
    throw new Error(
      typeof obj.error === 'string' && obj.error
        ? obj.error
        : "Couldn't analyze this image. Please try again."
    );
  }

  if (typeof obj.food_detected !== 'boolean') {
    throw new Error('Analysis service returned an unexpected response.');
  }

  if (obj.confidence !== undefined && typeof obj.confidence !== 'number') {
    obj.confidence = 0;
  }

  if (obj.items !== undefined && !Array.isArray(obj.items)) {
    throw new Error('Analysis service returned an unexpected response.');
  }

  return obj as unknown as VisionAIResponse;
}

// ---------------------------------------------------------------------------
// Vision AI Client
// ---------------------------------------------------------------------------

/**
 * Calls the backend endpoint which forwards the actual image to the vision AI.
 * The private API key never leaves the server.
 */
async function callBackendVisionAI(
  imageData: string,
  options: AnalyzeFoodOptions = {}
): Promise<VisionAIResponse> {
  // Guard: never upload a device URI in place of real image data.
  const payload = assertImageBase64(imageData);
  const extraImages = (options.extraImages || []).map((img) => assertImageBase64(img));
  const scanMode: ScanMode = options.scanMode || 'quick';

  const requestBody: Record<string, unknown> = {
    image: payload,
    scan_mode: scanMode,
  };
  if (extraImages.length > 0) requestBody.images = [payload, ...extraImages].slice(0, 3);
  if (typeof options.measuredGrams === 'number' && Number.isFinite(options.measuredGrams)) {
    requestBody.measured_grams = options.measuredGrams;
  }
  if (options.referenceObject) requestBody.reference_object = options.referenceObject;
  if (options.arMeasurement) requestBody.ar_measurement = options.arMeasurement;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AI_TIMEOUT);
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let response: Response;
  let rawText: string;
  try {
    response = await fetch(`${BACKEND_API_ENDPOINT}/api/analyze-food`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
    rawText = await response.text();
  } catch (err: unknown) {
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message || ''));
    if (isAbort) {
      if (externalSignal?.aborted && !timedOut) throw new Error('Analysis canceled.');
      if (timedOut) {
        throw new Error('Analysis timed out. Check your connection and try again.');
      }
    }
    throw new Error('Could not reach the analysis server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    console.error('Analysis server error:', response.status, rawText.slice(0, 200));
    let message = ANALYSIS_FAILED_MESSAGE;
    try {
      const parsedError = JSON.parse(rawText);
      if (typeof parsedError?.error === 'string' && parsedError.error) message = parsedError.error;
    } catch {
      /* non-JSON error body */
    }
    if (response.status === 429 && message === ANALYSIS_FAILED_MESSAGE) {
      message = 'Too many scans right now. Please wait a moment and try again.';
    } else if (response.status === 401 || response.status === 403) {
      message = 'Analysis service authentication failed. Check the server configuration.';
    } else if (response.status >= 500 && message === ANALYSIS_FAILED_MESSAGE) {
      message = 'The analysis service is busy. Please try again in a moment.';
    }
    throw new Error(message);
  }

  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('Analysis service returned an unreadable response.');
  }

  // Validate the response using the same schema the backend enforces
  return validateBackendResponse(data);
}

// ---------------------------------------------------------------------------
// Database matching helpers (shared logic, no AI involvement)
// ---------------------------------------------------------------------------

/** Extract the reference gram weight from a serving string like "1 plate (250g)" */
function referenceGramsFor(serving: string): number {
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i);
  return m ? parseFloat(m[1]) : 100;
}

/**
 * Deterministic match of an AI-identified food name against FOOD_DATABASE.
 * Uses the same scoring rules as the backend so both sides always agree on
 * which entry a given name resolves to.
 */
export function matchFoodName(name: string): FoodDBEntry | null {
  const n = name.toLowerCase().trim();
  if (!n) return null;

  let best: FoodDBEntry | null = null;
  let bestScore = 0;

  for (const food of FOOD_DATABASE) {
    let score = 0;
    const foodNameLower = food.name.toLowerCase();

    if (foodNameLower === n) {
      score = 100;
    } else if (foodNameLower.includes(n) || n.includes(foodNameLower)) {
      score = 70;
    } else {
      const nameTokens = new Set(n.split(/[^a-z0-9]+/).filter(Boolean));
      for (const kw of food.keywords) {
        const kwLower = kw.toLowerCase();
        if (kwLower === n) {
          score = Math.max(score, 80);
        } else if (kwLower.includes(n) || n.includes(kwLower)) {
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
    }
  }

  return best;
}

/** Use the existing deterministic search as a secondary net. */
function searchFoodName(name: string): FoodDBEntry | null {
  const results = searchFoods(name);
  if (results.length === 0) return null;
  const n = name.toLowerCase().trim();
  return (
    results.find((f) => f.name.toLowerCase() === n) ??
    results.find((f) => f.keywords.some((k) => k.toLowerCase() === n)) ??
    results[0]
  );
}

// ---------------------------------------------------------------------------
// Portion math (pure functions, reused by the portion editor)
// ---------------------------------------------------------------------------

export interface EditableFoodItem extends FoodItem {
  id: string;
  foodName: string;
  servingSize: string;
  /** Grams currently displayed / editable by the user */
  estimatedGrams: number;
  /** Nutrition per 100 g — lets us rescale instantly without re-analysis */
  per100g: { calories: number; protein: number; carbs: number; fat: number; fibre?: number };
  /** True when nutrition came from FOOD_DATABASE; false = unknown, not editable */
  dbMatch: boolean;
  /** Optional raw AI estimate for context */
  aiEstimatedGrams?: number;
  quantity?: number;
  /** Source of nutrition data */
  nutritionSource?: NutritionSource;
  /** Confidence in nutrition values (0-1) */
  nutritionConfidence?: number;
  /** Human-readable details about nutrition source */
  nutritionDetails?: string;
  /** Ingredient-level breakdown when available */
  ingredients?: IngredientNutrition[];
  /** True when nutrition lookup failed completely */
  nutritionLookupFailed?: boolean;
}

/**
 * Recomputes macros for a food item at a new gram weight, proportionally
 * scaling from the per-100g values. NO AI re-analysis needed.
 * Works for verified, ingredient-based, and estimated nutrition.
 * Returns zeros only for truly unavailable nutrition.
 */
export function recalculateForGrams(
  item: Pick<EditableFoodItem, 'per100g' | 'nutritionSource'>,
  grams: number
): { calories: number; protein: number; carbs: number; fat: number; fibre: number } {
  const g = Math.max(1, Math.round(grams));
  const f = item.per100g;
  
  // Only calculate if we have some nutrition data (not unavailable)
  if (item.nutritionSource === 'unavailable' || 
      (f.calories === 0 && f.protein === 0 && f.carbs === 0 && f.fat === 0)) {
    return { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  }
  
  return {
    calories: Math.round((f.calories * g) / 100),
    protein: Math.round(((f.protein * g) / 100) * 10) / 10,
    carbs: Math.round(((f.carbs * g) / 100) * 10) / 10,
    fat: Math.round(((f.fat * g) / 100) * 10) / 10,
    fibre: Math.round((((f.fibre ?? 0) * g) / 100) * 10) / 10,
  };
}

// ---------------------------------------------------------------------------
// Main Analysis Function
// ---------------------------------------------------------------------------

/**
 * Analyze a food photo using the vision AI pipeline.
 *
 * CRITICAL: the actual user image (base64) is sent to the vision AI model via
 * the secure backend. Private API keys NEVER leave the server. A file:// URI
 * is never uploaded — if base64 is unavailable this throws and the UI shows
 * a controlled error.
 */
export async function analyzeFood(
  imageData: string,
  options: AnalyzeFoodOptions = {}
): Promise<FoodAnalysisResult> {
  // Stage 0: validate that we have real image bytes
  const payload = assertImageBase64(imageData);

  // Stage 1: ML backend — validation, detection/identification, depth, portion
  // estimation, nutrition lookup and uncertainty ranges.
  const backend = await callBackendVisionAI(payload, options);
  const scanMode: ScanMode = options.scanMode || 'quick';

  // Stage 2: Non-food / unclear — NO fallback food, NO guessing
  if (!backend.food_detected || !backend.items || backend.items.length === 0) {
    const isUnclear = backend.image_type === 'unclear';
    return {
      foods: [],
      total: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      imageData,
      source: 'vision-ai',
      analysisId: backend.analysis_id,
      scanMode,
      warnings: backend.warnings,
      pipelineMode: backend.pipeline_mode,
      recognitionResult: {
        foodDetected: false,
        confidence: backend.confidence ?? 0,
        items: [],
        message: isUnclear
          ? 'Image is unclear. Please retake with better lighting.'
          : backend.message || 'No food detected. Please take a clear photo of your food.',
      },
    };
  }

  // Stage 3: Resolve each recognized item using the backend's nutrition resolution.
// The backend now returns nutritionSource, ingredients, and detailed nutrition info.
// We use the backend's calculated nutrition directly but also support local fallback.
  const foods: EditableFoodItem[] = [];
  const total = { calories: 0, protein: 0, carbs: 0, fat: 0 };

  for (const item of backend.items) {
    const name = (item.foodName ?? item.name ?? '').trim();
    if (!name) continue;

    const grams = Number(item.estimated_grams ?? item.estimatedGrams ?? 0);
    if (!Number.isFinite(grams) || grams <= 0) continue;

    const quantity = Number(item.quantity ?? 1);
    const confidence = Number.isFinite(Number(item.confidence)) ? Number(item.confidence) : 0.5;

    // Check if backend provided nutrition info (new enhanced response)
    const backendNutritionSource = (item as any).nutritionSource as NutritionSource | undefined;
    const backendNutritionConfidence = (item as any).nutritionConfidence as number | undefined;
    const backendNutritionDetails = (item as any).nutritionDetails as string | undefined;
    const backendIngredients = (item as any).ingredients as IngredientNutrition[] | undefined;
    const backendDbMatch = (item as any).dbMatch as boolean | undefined;
    const backendNutritionLookupFailed = (item as any).nutritionLookupFailed as boolean | undefined;

    // Use backend nutrition if available (it already did the matching)
    if (typeof item.calories === 'number' && typeof item.protein === 'number' &&
        typeof item.carbs === 'number' && typeof item.fat === 'number') {
      
      // Backend provided nutrition values - use them
      const calories = Math.round(item.calories);
      const protein = Math.round(item.protein * 10) / 10;
      const carbs = Math.round(item.carbs * 10) / 10;
      const fat = Math.round(item.fat * 10) / 10;

      // Calculate per100g for portion editing
      let per100g = { calories: 0, protein: 0, carbs: 0, fat: 0 };
      if (grams > 0) {
        per100g = {
          calories: Math.round((calories * 100) / grams),
          protein: Math.round(((protein * 100) / grams) * 10) / 10,
          carbs: Math.round(((carbs * 100) / grams) * 10) / 10,
          fat: Math.round(((fat * 100) / grams) * 10) / 10,
        };
      }

      const dbMatch = backendDbMatch ?? (backendNutritionSource === 'verified');
      const nutritionSource = backendNutritionSource ?? (dbMatch ? 'verified' : 'unavailable');
      const nutritionConfidence = backendNutritionConfidence ?? (dbMatch ? 1.0 : 0);
      const nutritionDetails = backendNutritionDetails ?? '';

      const range = item.weight_range;
      const std = item.standard_portions;
      foods.push({
        id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        foodName: item.foodName ?? name,
        name: item.foodName ?? name,
        originalName: name,
        servingSize: `${Math.round(grams)}g`,
        estimatedServing: `${Math.round(grams)}g`,
        calories,
        protein,
        carbs,
        fat,
        fibre: Math.round((Number(item.fibre ?? 0) + Number.EPSILON) * 10) / 10,
        confidence,
        estimatedGrams: Math.round(grams),
        per100g,
        dbMatch,
        aiEstimatedGrams: Math.round(grams),
        quantity: Number.isFinite(quantity) ? quantity : 1,
        // New fields for nutrition source tracking
        nutritionSource,
        nutritionConfidence,
        nutritionDetails,
        ingredients: backendIngredients,
        nutritionLookupFailed: backendNutritionLookupFailed ?? (nutritionSource === 'unavailable'),
        // Portion estimation metadata
        weightRange:
          range && typeof range.low_g === 'number' && typeof range.high_g === 'number'
            ? { lowG: Math.round(range.low_g), highG: Math.round(range.high_g) }
            : undefined,
        portionConfidence: typeof item.portion_confidence === 'number' ? item.portion_confidence : undefined,
        portionConfidenceLabel: item.portion_confidence_label,
        scaleSource: item.scale_source,
        scaleBasis: item.scale_basis,
        standardPortions:
          std && typeof std.small_g === 'number' && typeof std.medium_g === 'number' && typeof std.large_g === 'number'
            ? { smallG: Math.round(std.small_g), mediumG: Math.round(std.medium_g), largeG: Math.round(std.large_g) }
            : undefined,
        cookingMethod: item.cooking_method || undefined,
      });

      if (nutritionSource !== 'unavailable') {
        total.calories += calories;
        total.protein += protein;
        total.carbs += carbs;
        total.fat += fat;
      }
    } else {
      // Fallback: backend didn't provide nutrition (old response format)
      // Use local matching as before
      const dbEntry = matchFoodName(name) ?? searchFoodName(name);

      if (dbEntry) {
        const refGrams = referenceGramsFor(dbEntry.serving);
        const per100g = {
          calories: (dbEntry.calories / refGrams) * 100,
          protein: (dbEntry.protein / refGrams) * 100,
          carbs: (dbEntry.carbs / refGrams) * 100,
          fat: (dbEntry.fat / refGrams) * 100,
        };
        const macros = recalculateForGrams(
          { per100g, nutritionSource: 'verified' },
          grams
        );

        foods.push({
          id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          foodName: dbEntry.name,
          name: dbEntry.name,
          servingSize: `${Math.round(grams)}g`,
          estimatedServing: `${Math.round(grams)}g`,
          calories: macros.calories,
          protein: macros.protein,
          carbs: macros.carbs,
          fat: macros.fat,
          confidence,
          estimatedGrams: Math.round(grams),
          per100g,
          dbMatch: true,
          aiEstimatedGrams: Math.round(grams),
          quantity: Number.isFinite(quantity) ? quantity : 1,
          nutritionSource: 'verified',
          nutritionConfidence: 1.0,
          nutritionDetails: `From database: ${dbEntry.name}`,
        });

        total.calories += macros.calories;
        total.protein += macros.protein;
        total.carbs += macros.carbs;
        total.fat += macros.fat;
      } else {
        // Recognized food, but not in our database.
        // We DON'T invent nutrition — flag it so the UI can offer a manual search.
        foods.push({
          id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          foodName: name,
          name,
          servingSize: `${Math.round(grams)}g`,
          estimatedServing: `${Math.round(grams)}g`,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          confidence,
          estimatedGrams: Math.round(grams),
          per100g: { calories: 0, protein: 0, carbs: 0, fat: 0 },
          dbMatch: false,
          aiEstimatedGrams: Math.round(grams),
          quantity: Number.isFinite(quantity) ? quantity : 1,
          nutritionSource: 'unavailable',
          nutritionConfidence: 0,
          nutritionDetails: `No nutrition data available for "${name}". Please search manually or enter nutrition.`,
          nutritionLookupFailed: true,
        });
      }
    }
  }

  if (foods.length === 0) {
    throw new Error(ANALYSIS_FAILED_MESSAGE);
  }

  // Stage 4: Return complete result with recognition metadata
  return {
    foods,
    total: {
      calories: total.calories,
      protein: Math.round(total.protein * 10) / 10,
      carbs: Math.round(total.carbs * 10) / 10,
      fat: Math.round(total.fat * 10) / 10,
    },
    imageData,
    source: 'vision-ai',
    analysisId: backend.analysis_id,
    scanMode,
    needsConfirmation: backend.needs_confirmation,
    warnings: backend.warnings,
    pipelineMode: backend.pipeline_mode,
    totalCalorieRange:
      backend.total?.calorie_range && typeof backend.total.calorie_range.low === 'number' && typeof backend.total.calorie_range.high === 'number'
        ? { low: backend.total.calorie_range.low, high: backend.total.calorie_range.high }
        : undefined,
    recognitionResult: {
      foodDetected: true,
      confidence: backend.confidence ?? 0,
      items: backend.items.map((i) => ({
        name: i.foodName ?? i.name,
        quantity: Number(i.quantity ?? 1),
        estimatedGrams: Number(i.estimated_grams ?? i.estimatedGrams ?? 0),
        confidence: Number(i.confidence ?? 0.5),
      })) as RecognizedFoodItem[],
      message: backend.message,
    },
  };
}

// ---------------------------------------------------------------------------
// Legacy Compatibility Exports
// ---------------------------------------------------------------------------

/**
 * Exported for backward compatibility.
 * Note: the legacy name "mockFoodAnalysisService" now points at the REAL
 * vision-AI-backed pipeline; the name is kept only so existing imports
 * (AppContext, camera screen) keep working.
 */
export const foodAnalysisService = {
  analyzeFood,
  submitFeedback,
};

export interface ScanFeedbackPayload {
  analysisId?: string;
  original: {
    name: string;
    grams?: number;
    ingredients?: IngredientNutrition[];
    cookingMethod?: string;
  };
  corrected: {
    name: string;
    grams: number;
    ingredients?: Array<{ name: string; grams: number }>;
    cookingMethod?: string;
    calories?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
  };
  weightSource: 'scale' | 'reference' | 'guess';
  consent: boolean;
  image?: string;
}

/**
 * Sends a user correction to the backend feedback proxy. Images are sent only
 * when the user explicitly consents. Failures are silent (feedback is not
 * required for logging a meal).
 */
export async function submitFeedback(payload: ScanFeedbackPayload): Promise<boolean> {
  try {
    const body: Record<string, unknown> = {
      analysis_id: payload.analysisId,
      original: payload.original,
      corrected: payload.corrected,
      weight_source: payload.weightSource,
      consent: payload.consent,
    };
    if (payload.consent && payload.image) body.images = [payload.image];
    const res = await fetch(`${BACKEND_API_ENDPOINT}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const mockFoodAnalysisService = foodAnalysisService;

export { FOOD_DATABASE, searchFoods };
export { NutritionSource } from './foodNameMatching';

// Export the backend endpoint config for diagnostics and tests.
export { BACKEND_API_ENDPOINT, AI_TIMEOUT };

// ---------------------------------------------------------------------------
// End of Food Analysis Service
// ---------------------------------------------------------------------------
