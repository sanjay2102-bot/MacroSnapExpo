/**
 * Secure Backend API for MacroSnapExpo Food Scanner
 * ---------------------------------------------------------------------------
 * Sends the ACTUAL user-captured image to a multimodal vision AI model.
 * Private API keys NEVER leave the server.
 *
 * Architecture:
 *   Expo Mobile App
 *     ↓ POST /api/analyze-food (base64 JPEG data URL)
 *   Secure Backend (this server)
 *     ↓ forwards the image to Gemini vision AI (server-side, private key)
 *   Gemini Vision
 *     ↓ structured JSON: is it food? which foods? how many grams?
 *   Backend
 *     ↓ validates + looks up nutrition in FOOD_DATABASE (AI never invents
 *       nutrition values)
 *   Expo Mobile App
 *     ↓ shows results to user for review before logging to diary
 *--------------------------------------------------------------------------
 */

import express from 'express';
import crypto from 'crypto';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bodyParser from 'body-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Import the FOOD_DATABASE (shared with the Expo app)
import { FOOD_DATABASE } from '../src/data/foods';
// Import the new food name matching system
import {
  normalizeFoodName,
  findBestDatabaseMatch,
  calculateIngredientNutrition,
  getReferenceGrams,
  calculateNutritionFromEntry,
  type NutritionInfo,
  type IngredientNutrition,
} from '../src/utils/foodNameMatching';
// Import authentication dependencies
import bcrypt from 'bcryptjs';
import { registerAuthRoutes } from './auth';
import {
  analyzeWithMlService,
  getMlServiceConfig,
  getMlServiceHealth,
  isMlServiceConfigured,
  submitMlFeedback,
  anonymousUserRef,
} from './mlService';

// authenticateJWT attaches the decoded token payload to req.user.
declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; email?: string; name?: string };
    }
  }
}

// Authentication configuration lives in auth.ts (JWT_SECRET is required in production).

// ---------------------------------------------------------------------------
// .env loading (tsx does not auto-load .env files)
// ---------------------------------------------------------------------------
// Supports both `KEY=value` and `KEY: value` styles. Missing values are left
// unset so provider selection can fail loudly instead of guessing.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadDotEnv(): void {
  const candidates = [path.join(__dirname, '.env'), path.join(__dirname, '..', '.env')];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const raw = fs.readFileSync(envPath, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const m = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(.*)$/);
        if (!m) continue;
        const key = m[1];
        if (process.env[key] !== undefined) continue;
        let value = m[2].trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
          value = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r');
        }
        process.env[key] = value;
      }
      console.log(`[env] loaded ${path.basename(envPath)}`);
      return;
    } catch (err) {
      console.error(`[env] failed to read ${envPath}:`, err);
    }
  }
}

loadDotEnv();

// App configuration
const app = express();
// Ignore PORT=0 (an unusable port). 0 is sometimes present in environments as
// a placeholder; binding to it would pick a random port nobody can find.
const rawPort = Number(process.env.PORT);
const PORT = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3001;

// Security middleware
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 })); // 100 requests per 15min

// Body parsing for base64 images
app.use(bodyParser.json({ limit: '50mb' }));

// ============================================================
// STEP 2: SECURE AI ENDPOINT
// ============================================================

/**
 * POST /api/analyze-food
 *
 * Request body:
 * {
 *   image: string — REQUIRED. The exact base64 JPEG captured by the Expo
 *                   camera, as a `data:image/jpeg;base64,...` data URL (a raw
 *                   base64 string is also accepted).
 * }
 *
 * Response:
 * {
 *   success: boolean,
 *   food_detected: boolean,
 *   image_type: 'food' | 'non_food' | 'unclear',
 *   items: [{ name, quantity, estimated_grams, confidence }],
 *   message?: string,
 *   nutrition_available: boolean,
 *   error?: string
 * }
 *
 * SECURITY:
 * - Private AI API key is NEVER exposed to the Expo client
 * - The key is stored server-side only in environment variables
 * - Request body is validated
 * - Image size is limited
 * - Rate limiting is enforced
 */

interface VisionAIResponse {
  food_detected: boolean;
  confidence: number;
  items?: Array<{
    name: string;
    quantity: number;
    estimated_grams: number;
    confidence: number;
  }>;
  message?: string;
  image_type?: 'food' | 'non_food' | 'unclear';
}

// Vision AI provider configuration
// Failover chain: ALL of these are vision-capable (multimodal) Gemini models.
// We never fall back to a text-only model — if every vision model is
// unavailable the analysis fails with a controlled error instead.
// Order: flash first (most free-tier capacity under load), then pro.
// NOTE: Model names must match what your API key/project has access to.
// Configure via VISION_MODELS env var or edit this default.
// Primary: gemini-3.5-flash-lite (measured 3-5 s, highest accuracy on test
// photos). Fallback: gemini-3.6-flash (accurate, ~13 s). Both are multimodal.
const VISION_MODELS: string[] = (
  process.env.VISION_MODELS ||
  'gemini-3.5-flash-lite,gemini-3.6-flash'
)
  .split(',')
  .map((m: string) => m.trim())
  .filter(Boolean);

const VISION_CONFIG = {
  provider: process.env.VISION_PROVIDER || 'gemini',
  models: VISION_MODELS,
  timeout: 20000, // 20s per attempt — measured latency is 3-5s primary, ~13s fallback
  maxImageSize: 5 * 1024 * 1024, // 5MB max
  maxAttemptsPerModel: 2, // retry transient 429/5xx/unreadable only; timeouts and bad models fail over immediately
  totalBudgetMs: 40000, // hard ceiling across all models/retries so a scan always returns
};

const AI_API_KEY = process.env.AI_API_KEY;

if (!AI_API_KEY) {
  // Fail loudly at startup. A silent demo mode is exactly how this app ended
  // up returning random foods — that mode is gone for good.
  console.error(
    'FATAL: AI_API_KEY is not set. Food analysis cannot run without a real ' +
      'vision provider. Set AI_API_KEY (+ VISION_PROVIDER) in server/.env or ' +
      'the process environment and restart.'
  );
  process.exit(1);
}
if (VISION_CONFIG.provider !== 'gemini') {
  console.error(
    `FATAL: Unsupported VISION_PROVIDER "${VISION_CONFIG.provider}". ` +
      `Only "gemini" is wired up. Update server/index.ts if you need another provider.`
  );
  process.exit(1);
}

// The Gemini API key format tells us how it must be transmitted:
//  - Legacy keys ("AIza...")  -> accepted as ?key= query param or header
//  - Cloud API keys ("AQ....") -> accepted ONLY via the x-goog-api-key header
//    (the legacy @google/generative-ai SDK sends ?key=..., so keys in the new
//    format silently fail with it — this server always uses the header).
const KEY_FORMAT = AI_API_KEY.startsWith('AIza')
  ? 'legacy'
  : AI_API_KEY.startsWith('AQ.')
    ? 'cloud-v2'
    : 'unknown';

// ============================================================
// STEP 3: REAL IMAGE ANALYSIS WITH VISION AI
// ============================================================

/**
 * Builds the food-identification prompt. The model receives the REAL image
 * as a separate inline_data part — the prompt only instructs it how to
 * analyze what it sees and how to answer.
 */
function buildFoodPrompt(): string {
  const prompt = `You are a food-recognition assistant for a nutrition tracking app. You are given one real photo captured by the user. Analyze the actual visual content of the image.

Respond with a single JSON object matching EXACTLY this schema:
{
  "food_detected": boolean,
  "confidence": number,          // 0.0-1.0, your overall certainty
  "image_type": "food" | "non_food" | "unclear",
  "items": [
    {
      "name": string,            // English food name, capitalized
      "quantity": number,        // number of pieces/units visible, >= 1
      "estimated_grams": number, // total weight in grams of that item
      "confidence": number       // 0.0-1.0 per item
    }
  ],
  "message": string              // optional short explanation
}

DECISION RULES (follow them strictly):
1. Is the image FOOD at all? Decide from the actual pixels. A burger, pizza, biryani, roti, dosa, idli, chicken curry, samosa, paneer dish, cake, fruit, packaged food with visible product, or any prepared dish = food. A random room, a leg/body, clothes, a laptop, furniture, a wall, screenshots, or anything inedible = NOT food.
2. If NOT food: set food_detected=false, image_type="non_food", confidence=0.95+, items=[] and put a short reason in "message". NEVER invent a food name for a non-food image.
3. If the photo is too blurry/dark/close to tell: food_detected=false, image_type="unclear", items=[].
4. If food IS detected: identify every distinct food item visible (up to 5). Use simple, common English names. Include the cuisine style when relevant (e.g. "Chicken Biryani", "Masala Dosa", "Roti", "Butter Chicken", "Cheeseburger", "Margherita Pizza"). Name actual dishes, not ingredients or vague labels: write "Mixed Vegetable Curry" instead of "Curry", "Raita" for the yogurt side, "Steamed Rice" instead of "Rice", and never output "Spices" as a food item. If a side dish or bowl is visible, identify it specifically (e.g. "Raita", "Chicken Curry").
5. Estimate a realistic portion in grams for each item from visual cues (plate size, utensils, hands). Typical single servings: roti 40g, dosa 80g, idli 60g each, biryani plate 250g, burger 120g, pizza slice 80g, curry bowl 250g.
6. "quantity" is how many separate pieces/units are visible of that item; estimated_grams is the TOTAL weight for all of them together.
7. Do NOT output any nutrition values (calories, protein, carbs, fat). You only identify foods and portions. Nutrition is looked up from a verified database by the server.
8. If the same food appears in multiple places, treat it as one item with a larger total quantity/weight.
9. Respond with ONLY the JSON object. No markdown fences, no commentary.`;
  return prompt;
}

/**
 * ONE attempt against ONE vision model. The actual captured image bytes are
 * embedded in the request as `inline_data` — a real multimodal image input,
 * not a text description of the image. The key is sent via the
 * `x-goog-api-key` header so both legacy (AIza…) and Cloud-v2 (AQ.…) key
 * formats authenticate correctly.
 */
async function callSingleVisionModel(
  model: string,
  base64Data: string,
  timeoutMs: number = VISION_CONFIG.timeout
): Promise<VisionAIResponse> {
  const prompt = buildFoodPrompt();

  // Multimodal request: the REAL image bytes go to the model as inline_data.
  const requestBody = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: 'image/jpeg',
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1, // deterministic identification
      maxOutputTokens: 1024,
      responseMimeType: 'application/json', // force valid JSON output
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/` +
      `${model}:generateContent`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': AI_API_KEY!,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = '';
      try {
        detail = (await res.json())?.error?.message ?? '';
      } catch {
        detail = await res.text().catch(() => '');
      }
      console.error(
        `Gemini API error ${res.status} (${model}):`,
        detail.slice(0, 500)
      );
      if (res.status === 401 || res.status === 403) {
        throw new Error('Vision AI authentication failed. Check AI_API_KEY on the server.');
      }
      if (res.status === 429) {
        throw new Error('Vision AI is busy right now. Please try again in a moment.');
      }
      if (res.status === 400 || res.status === 404) {
        // Unknown/unavailable model: fail over to the next model immediately.
        throw new Error('Vision AI model unavailable.');
      }
      throw new Error('Vision AI service unavailable. Please try again.');
    }

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      promptFeedback?: { blockReason?: string };
    };

    const text = payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      // Model returned no candidates (safety block, empty response, etc.)
      const blocked = payload.promptFeedback?.blockReason;
      console.error(
        'Gemini returned no text. blockReason:',
        blocked ?? 'none',
        'payload:',
        JSON.stringify(payload).slice(0, 400)
      );
      throw new Error('Vision AI returned no result for this image. Please try another photo.');
    }

    // Parse JSON from the model output (strip markdown fences if present)
    let parsed: unknown;
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : text);
    } catch {
      console.error('Failed to parse Gemini response as JSON:', text.slice(0, 500));
      throw new Error('Vision AI returned an unreadable response. Please try again.');
    }

    return parsed as VisionAIResponse;
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new Error('Vision AI request timed out. Please try again.');
      }
      if (
        error.message.includes('authentication failed') ||
        error.message.includes('unreadable response') ||
        error.message.includes('no result') ||
        error.message.includes('timed out')
      ) {
        throw error; // already user-meaningful
      }
    }
    console.error('Gemini Vision API call failed:', error);
    throw new Error('Vision AI service unavailable. Please try again.');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Orchestrates the vision call across ALL configured vision-capable models.
 * Retry policy per model: 2 attempts (handles transient 503 "high demand").
 * Failover: next vision model on repeated failure. Every model in the chain
 * is multimodal — we NEVER fall back to a text-only model.
 */
async function callVisionAI(imageDataUrl: string): Promise<VisionAIResponse> {
  // Strip the data URL prefix if present (accepts raw base64 too).
  let base64Data = imageDataUrl.replace(/^data:[^;]+;base64,/, '');
  if (!base64Data || base64Data.length < 100) {
    throw new Error('No usable image data was provided for analysis.');
  }

  // Ensure base64 is properly padded (length must be multiple of 4)
  const padding = base64Data.length % 4;
  if (padding > 0) {
    base64Data += '='.repeat(4 - padding);
  }

  const errors: string[] = [];
  const deadline = Date.now() + VISION_CONFIG.totalBudgetMs;

  for (const model of VISION_CONFIG.models) {
    if (Date.now() > deadline) break; // global analysis budget exhausted
    for (let attempt = 1; attempt <= VISION_CONFIG.maxAttemptsPerModel; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 1500) break;
      try {
        const result = await callSingleVisionModel(
          model,
          base64Data,
          Math.min(VISION_CONFIG.timeout, remaining)
        );
        if (model !== VISION_CONFIG.models[0]) {
          console.log(`[vision] succeeded via failover model ${model}`);
        }
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // Auth errors are not transient — abort immediately, no retry/failover.
        if (msg.includes('authentication failed')) throw err;
        errors.push(`${model}#${attempt}: ${msg}`);
        console.error(`[vision] ${model} attempt ${attempt} failed: ${msg}`);
        // Timeouts, unavailable models, unreadable output and empty results
        // are not worth retrying on the same model: fail over now.
        if (
          msg.includes('timed out') ||
          msg.includes('model unavailable') ||
          msg.includes('unreadable response') ||
          msg.includes('no result')
        ) {
          break;
        }
        if (attempt < VISION_CONFIG.maxAttemptsPerModel) {
          await new Promise((r) => setTimeout(r, 400 * attempt)); // small backoff
        }
      }
    }
  }

  console.error('[vision] all vision models failed:', errors.join(' | '));
  // Surface the most useful message for the user.
  if (errors.some((e) => e.includes('busy'))) {
    throw new Error('Vision AI is busy right now. Please try again in a moment.');
  }
  throw new Error('Vision AI service unavailable. Please try again.');
}

// ============================================================
// STEP 4: STRUCTURED RESPONSE HANDLING
// ============================================================

/**
 * Validates the vision AI response against a strict schema.
 * Only allows known fields. Rejects malformed responses.
 */
function validateVisionResponse(data: unknown): Partial<VisionAIResponse> & { error?: string } {
  if (!data || typeof data !== 'object') {
    return { error: 'Invalid AI response: not an object' };
  }

  const obj = data as Record<string, unknown>;
  const result: Partial<VisionAIResponse> = {};

  // Validate foodDetected
  if (typeof obj.food_detected === 'boolean') {
    result.food_detected = obj.food_detected;
  } else {
    return { error: 'Invalid AI response: missing or invalid food_detected' };
  }

  // Validate confidence
  if (typeof obj.confidence === 'number' && obj.confidence >= 0 && obj.confidence <= 1) {
    result.confidence = obj.confidence;
  } else if (typeof obj.confidence === 'number') {
    // Some models return 0-100 — normalize instead of failing the whole analysis
    result.confidence = Math.max(0, Math.min(1, obj.confidence / 100));
  } else {
    return { error: 'Invalid AI response: invalid confidence' };
  }

  // Validate image_type if provided
  if (obj.image_type && typeof obj.image_type === 'string') {
    const validTypes = ['food', 'non_food', 'unclear'];
    if (validTypes.includes(obj.image_type)) {
      result.image_type = obj.image_type as VisionAIResponse['image_type'];
    }
  }

  // Validate items array
  if (Array.isArray(obj.items)) {
    try {
      result.items = obj.items.map((item: unknown, idx: number) => {
        if (!item || typeof item !== 'object') {
          throw new Error(`Invalid item ${idx}: not an object`);
        }
        const i = item as Record<string, unknown>;

        if (typeof i.name !== 'string' || i.name.trim() === '') {
          throw new Error(`Invalid item ${idx}: missing name`);
        }
        // Numeric fields may arrive as numeric strings — coerce.
        const quantity = typeof i.quantity === 'number' ? i.quantity : Number(i.quantity);
        const estimated = typeof i.estimated_grams === 'number' ? i.estimated_grams : Number(i.estimated_grams);
        let confidence = typeof i.confidence === 'number' ? i.confidence : Number(i.confidence);
        if (Number.isFinite(confidence) && confidence > 1) confidence = Math.min(1, confidence / 100);

        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error(`Invalid item ${idx}: invalid quantity`);
        }
        if (!Number.isFinite(estimated) || estimated <= 0) {
          throw new Error(`Invalid item ${idx}: invalid estimated_grams`);
        }
        if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
          throw new Error(`Invalid item ${idx}: invalid confidence`);
        }

        return {
          name: i.name.trim(),
          quantity: Math.round(quantity),
          estimated_grams: Math.round(estimated),
          confidence,
        };
      });
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid AI response: items' };
    }
  }

  // Validate message if provided
  if (typeof obj.message === 'string') {
    result.message = obj.message;
  }

  return result;
}

// ============================================================
// STEP 5: NUTRITION FROM DATABASE (NOT AI)
// ============================================================

/**
 * Looks up nutrition from the verified FOOD_DATABASE.
 * The AI identifies the food name, but nutrition values come
 * from our database — never invented by the AI.
 */
function lookupNutrition(
  recognizedItem: { name: string; estimated_grams: number },
  matchedEntry?: { name: string; serving: string; calories: number; protein: number; carbs: number; fat: number }
): {
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  estimatedServing: string;
  /** True when the AI name matched a database entry; false when nutrition is unavailable */
  matched: boolean;
} | null {
  // If the caller already resolved a database entry, use it directly.
  if (matchedEntry) {
    const refGramMatch = matchedEntry.serving.match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i);
    const referenceGrams = refGramMatch ? parseFloat(refGramMatch[1]) : 100;
    const scale = recognizedItem.estimated_grams / referenceGrams;

    return {
      name: matchedEntry.name,
      serving: matchedEntry.serving,
      calories: Math.round(matchedEntry.calories * scale),
      protein: Math.round(matchedEntry.protein * scale * 10) / 10,
      carbs: Math.round(matchedEntry.carbs * scale * 10) / 10,
      fat: Math.round(matchedEntry.fat * scale * 10) / 10,
      estimatedServing: `${recognizedItem.estimated_grams}g`,
      matched: true,
    };
  }

  // Unmatched item: return the AI-identified name with NO nutrition values.
  return {
    name: recognizedItem.name,
    serving: 'unknown',
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    estimatedServing: `${recognizedItem.estimated_grams}g`,
    matched: false,
  };
}

// Token-based keyword scoring used to resolve an AI food name to the best
// entry in FOOD_DATABASE. Deterministic — same name always maps to the same
// entry, so stale/incorrect mappings cannot occur.
function matchFoodDatabase(name: string): { entry: typeof FOOD_DATABASE[number] | null; score: number } {
  const n = name.toLowerCase().trim();
  if (!n) return { entry: null, score: 0 };

  let best: typeof FOOD_DATABASE[number] | null = null;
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

  return { entry: best, score: bestScore };
}

// ============================================================
// STEP 6: NO FAKE FALLBACKS
// ============================================================

// The backend NEVER returns fake food names when analysis fails.
// Non-food images return food_detected=false with an explanatory message.
// Recognized foods missing from the database are returned with zeroed
// nutrition and matched=false so the UI can say so explicitly.
// There is no demo/random/fallback food generator anywhere in this file.

// ============================================================
// STEP 7: ENVIRONMENT VARIABLES
// ============================================================

// Create .env.example if it doesn't exist
const envExamplePath = path.join(__dirname, '.env.example');
const envExampleContent = `# MacroSnapExpo Backend Environment Variables
# ---------------------------------------------------------------------------
# AI Vision Provider Configuration
# ---------------------------------------------------------------------------
# The private AI API key must NEVER be exposed to the Expo client.
# Set this in your hosting environment (Vercel, Railway, Render, etc.)
AI_API_KEY=your_ai_api_key_here

# Vision Provider: gemini (the only provider wired up)
VISION_PROVIDER=gemini

# CORS configuration
CORS_ORIGIN=http://localhost:19006

# ---------------------------------------------------------------------------
# Security
# ---------------------------------------------------------------------------
# Rate limiting is configured in server/index.ts
# Do not expose private keys in client-side code!
`;

if (!fs.existsSync(envExamplePath)) {
  fs.writeFileSync(envExamplePath, envExampleContent);
  console.log('.env.example created');
}

// ============================================================
// STEP 8: MAIN ANALYSIS ENDPOINT
// ============================================================

/**
 * Main analysis endpoint.
 * Expo app sends the image base64, backend forwards it to the vision AI,
 * validates the response, looks up nutrition from FOOD_DATABASE,
 * and returns a complete result to the Expo app.
 */
// Small server-side cache for duplicate scans (same images + options).
// Complements the ML-service cache so repeated scans are instant even when
// the built-in fallback pipeline is used.
const ANALYSIS_CACHE_TTL_MS = 60 * 60 * 1000;
const ANALYSIS_CACHE_MAX = 64;
const analysisCache = new Map<string, { expires: number; body: Record<string, unknown> }>();

function analysisCacheKey(
  body: Record<string, unknown>,
  images: string[],
  scanMode: string,
  measuredGrams: number | undefined
): string {
  const h = crypto.createHash('sha256');
  h.update(`mode=${scanMode}|grams=${measuredGrams ?? ''}`);
  h.update(`|ref=${JSON.stringify(body.reference_object ?? null)}`);
  h.update(`|ar=${JSON.stringify(body.ar_measurement ?? null)}`);
  for (const img of images) {
    h.update('|');
    h.update(crypto.createHash('sha256').update(img).digest('hex'));
  }
  return h.digest('hex');
}

function cacheAnalysis(key: string, payload: Record<string, unknown>): void {
  if (payload?.success !== true) return;
  analysisCache.set(key, { expires: Date.now() + ANALYSIS_CACHE_TTL_MS, body: payload });
  while (analysisCache.size > ANALYSIS_CACHE_MAX) {
    const oldest = analysisCache.keys().next().value;
    if (oldest === undefined) break;
    analysisCache.delete(oldest);
  }
}

app.post('/api/analyze-food', async (req, res) => {
  const startedAt = Date.now();
  let logMode = 'unknown';
  res.on('finish', () => {
    console.log(
      `[analyze] status=${res.statusCode} ms=${Date.now() - startedAt} scan_mode=${logMode} ` +
        `pipeline=${(res as any)._pipelineMode || 'none'} cached=${(res as any)._cached ? 'yes' : 'no'}`
    );
  });
  try {
    const body = req.body ?? {};
    const singleImage = body.image;
    const imageList: unknown[] = Array.isArray(body.images) ? body.images : singleImage ? [singleImage] : [];
    const scanMode = body.scan_mode === 'precision' || body.scan_mode === 'exact' ? body.scan_mode : 'quick';
    if (typeof body.scan_mode === 'string' && !['quick', 'precision', 'exact'].includes(body.scan_mode)) {
      return res.status(400).json({ success: false, error: 'scan_mode must be quick, precision or exact.' });
    }
    logMode = scanMode;
    let measuredGrams: number | undefined;
    if (body.measured_grams !== undefined && body.measured_grams !== null && body.measured_grams !== '') {
      measuredGrams = Number(body.measured_grams);
      if (!Number.isFinite(measuredGrams) || measuredGrams < 1 || measuredGrams > 5000) {
        return res.status(400).json({ success: false, error: 'Measured weight must be between 1 and 5000 g.' });
      }
    }
    if (scanMode === 'exact' && measuredGrams === undefined) {
      return res.status(400).json({ success: false, error: 'Exact mode needs a measured weight in grams.' });
    }

    // Validate request
    if (imageList.length === 0 || typeof imageList[0] !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'No image provided for analysis.',
      });
    }
    if (imageList.length > 3) {
      return res.status(400).json({ success: false, error: 'Too many images. Max 3 per scan.' });
    }
    for (const candidate of imageList) {
      if (typeof candidate !== 'string') {
        return res.status(400).json({ success: false, error: 'Each image must be a base64 string.' });
      }
      const payload = candidate.replace(/^data:[^;]+;base64,/, '');
      if (!payload || payload.length < 100) {
        return res.status(400).json({
          success: false,
          error: 'Image payload is empty or too small to analyze.',
        });
      }
      const imageSize = Buffer.from(payload, 'base64').length;
      if (imageSize > VISION_CONFIG.maxImageSize) {
        return res.status(400).json({
          success: false,
          error: `Image too large: ${(imageSize / 1024 / 1024).toFixed(1)}MB. Max: ${VISION_CONFIG.maxImageSize / 1024 / 1024}MB`,
        });
      }
    }
    const images = imageList as string[];
    const image = images[0];

    // Duplicate-scan cache: same image bytes + options returns the previous
    // result immediately without another AI call.
    const cacheKey = analysisCacheKey(body, images, scanMode, measuredGrams);
    const cachedEntry = analysisCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expires > Date.now()) {
      (res as any)._pipelineMode = cachedEntry.body.pipeline_mode || 'cache';
      (res as any)._cached = true;
      return res.json({ ...cachedEntry.body, cached: true });
    }
    if (cachedEntry) analysisCache.delete(cacheKey);

    // Preferred path: external Python ML service (validation, depth,
    // portion estimation with ranges, nutrition DB, feedback). If it is not
    // configured or fails, fall back to the built-in Gemini pipeline below.
    if (isMlServiceConfigured()) {
      try {
        const mlResult = await analyzeWithMlService({
          images,
          scanMode,
          measuredGrams,
          referenceObject: body.reference_object && typeof body.reference_object === 'object' ? body.reference_object : undefined,
          arMeasurement: body.ar_measurement && typeof body.ar_measurement === 'object' ? body.ar_measurement : undefined,
        });
        if (mlResult) {
          const payload = { ...mlResult, pipeline_mode: 'ml-service' };
          cacheAnalysis(cacheKey, payload);
          (res as any)._pipelineMode = 'ml-service';
          (res as any)._cached = mlResult.cached === true;
          return res.json(payload);
        }
      } catch (mlErr) {
        console.error('[ml-service] analysis failed, using built-in pipeline:', mlErr instanceof Error ? mlErr.message : mlErr);
      }
    }

    // Stage 1: Call vision AI for food detection + identification
    const aiResponse = await callVisionAI(image);

    // Stage 2: Validate the AI response
    const validated = validateVisionResponse(aiResponse);
    if (validated.error) {
      return res.status(502).json({
        success: false,
        error: 'The vision AI returned an unexpected response. Please try again.',
      });
    }

    // Stage 3: Handle non-food / unclear images — NEVER guess a food
    if (
      !validated.food_detected ||
      validated.image_type === 'non_food' ||
      validated.image_type === 'unclear' ||
      !validated.items ||
      validated.items.length === 0
    ) {
      const noFoodPayload = {
        success: true,
        analysis_id: `legacy-${Date.now().toString(36)}`,
        scan_mode: scanMode,
        food_detected: false,
        image_type: validated.image_type || 'non_food',
        confidence: validated.confidence || 0,
        items: [],
        message:
          validated.message ||
          (validated.image_type === 'unclear'
            ? 'Image is unclear. Please retake with better lighting.'
            : 'No food detected. Please take a clear photo of your food.'),
        nutrition_available: false,
        total: { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, calorie_range: { low: 0, high: 0 } },
        warnings: [],
        pipeline_mode: 'builtin-fallback',
      };
      cacheAnalysis(cacheKey, noFoodPayload);
      (res as any)._pipelineMode = 'builtin-fallback';
      return res.json(noFoodPayload);
    }

    // Stage 4: Resolve each recognized item against FOOD_DATABASE with ingredient-based fallback.
    // Nutrition values come from the database only — never from the AI.
    // Uses: exact match -> ingredient-based calculation -> weak match -> unavailable
    const foodsWithNutrition = [];
    let totalCalories = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;
    let nutritionAvailable = false;

    for (const item of validated.items) {
      const aiName = item.name;
      const grams = item.estimated_grams;
      
      // Try the full nutrition resolution chain
      const { entry, score, strategy } = findBestDatabaseMatch(aiName);
      
      let nutrition: NutritionInfo;
      let matchedEntry: typeof FOOD_DATABASE[number] | null = null;
      let ingredients: IngredientNutrition[] = [];
      let dbMatch = false;
      
      if (entry && score >= 70) {
        // Strong verified match
        nutrition = calculateNutritionFromEntry(entry, grams);
        matchedEntry = entry;
        dbMatch = true;
        console.log(`[nutrition] Verified match (${strategy}, score=${score}): ${entry.name} for "${aiName}"`);
      } else {
        // Try ingredient-based calculation
        // Note: backend AI doesn't currently return ingredients, so we infer from patterns
        const ingredientResult = calculateIngredientNutrition(aiName, grams, undefined);
        
        if (ingredientResult) {
          // Ingredient-based calculation successful
          nutrition = ingredientResult.nutrition;
          ingredients = ingredientResult.ingredients;
          dbMatch = false; // Not a direct DB match, but calculated from DB entries
          console.log(`[nutrition] Ingredient-based: ${nutrition.calories} kcal for "${aiName}" (confidence: ${nutrition.confidence})`);
        } else if (entry && score >= 40) {
          // Weak database match - use but mark as estimated
          nutrition = calculateNutritionFromEntry(entry, grams);
          nutrition.source = 'estimated';
          nutrition.confidence = 0.5;
          nutrition.details = `Weak database match (${strategy}, score=${score}): ${entry.name} — nutrition may be inaccurate`;
          matchedEntry = entry;
          dbMatch = false;
          console.log(`[nutrition] Weak/estimated match (${strategy}, score=${score}): ${entry.name} for "${aiName}"`);
        } else {
          // No reliable nutrition available
          nutrition = {
            calories: 0,
            protein: 0,
            carbs: 0,
            fat: 0,
            source: 'unavailable',
            confidence: 0,
            details: `No nutrition data available for "${aiName}". Please search manually or enter nutrition.`,
          };
          dbMatch = false;
          console.log(`[nutrition] Unavailable for: "${aiName}"`);
        }
      }

      const displayName = matchedEntry?.name || aiName;
      // Legacy fallback has no scale calibration: report a realistic range
      // (Quick scan, +/-35%) and label the source clearly.
      const isMeasured = scanMode === 'exact' && measuredGrams !== undefined && foodsWithNutrition.length === 0;
      const finalGrams = isMeasured ? Math.round(measuredGrams!) : grams;
      if (isMeasured) {
        const refGrams = matchedEntry ? getReferenceGrams(matchedEntry.serving) : 100;
        const scale = finalGrams / refGrams;
        nutrition = {
          ...nutrition,
          calories: matchedEntry ? Math.round(matchedEntry.calories * scale) : nutrition.calories,
          protein: matchedEntry ? Math.round(matchedEntry.protein * scale * 10) / 10 : nutrition.protein,
          carbs: matchedEntry ? Math.round(matchedEntry.carbs * scale * 10) / 10 : nutrition.carbs,
          fat: matchedEntry ? Math.round(matchedEntry.fat * scale * 10) / 10 : nutrition.fat,
        };
      }
      const errorPct = isMeasured ? 0 : 35;
      const lowG = isMeasured ? finalGrams : Math.max(5, Math.round((finalGrams * (1 - errorPct / 100)) / 5) * 5);
      const highG = isMeasured ? finalGrams : Math.ceil((finalGrams * (1 + errorPct / 100)) / 5) * 5;
      
      foodsWithNutrition.push({
        foodName: displayName,
        name: displayName,
        serving: matchedEntry?.serving || 'unknown',
        servingSize: `${finalGrams}g`,
        estimatedServing: `${finalGrams}g`,
        estimated_grams: finalGrams,
        estimatedGrams: finalGrams,
        quantity: item.quantity,
        calories: nutrition.calories,
        protein: nutrition.protein,
        carbs: nutrition.carbs,
        fat: nutrition.fat,
        fibre: 0,
        confidence: item.confidence,
        dbMatch,
        nutritionSource: nutrition.source,
        nutritionConfidence: nutrition.confidence,
        nutritionDetails: nutrition.details,
        ingredients: ingredients.length > 0 ? ingredients : undefined,
        nutritionLookupFailed: nutrition.source === 'unavailable',
        weight_range: { low_g: lowG, high_g: highG },
        portion_confidence: isMeasured ? 0.95 : 0.45,
        portion_confidence_label: isMeasured ? 'high' : 'low',
        scale_source: isMeasured ? 'measured' : 'standard_portion',
        scale_basis: isMeasured
          ? 'Weight entered by the user (Exact mode).'
          : 'Built-in fallback: visual estimate with a standard serving. Start the ML service for calibrated ranges.',
        standard_portions: {
          small_g: Math.round(finalGrams * 0.67),
          medium_g: finalGrams,
          large_g: Math.round(finalGrams * 1.5),
        },
        cooking_method: null,
        calorie_range: isMeasured
          ? { low: nutrition.calories, high: nutrition.calories }
          : { low: Math.round(nutrition.calories * 0.8), high: Math.round(nutrition.calories * 1.25) },
      });

      if (nutrition.source !== 'unavailable' && (nutrition.calories > 0 || nutrition.protein > 0 || nutrition.carbs > 0 || nutrition.fat > 0)) {
        nutritionAvailable = true;
        totalCalories += nutrition.calories;
        totalProtein += nutrition.protein;
        totalCarbs += nutrition.carbs;
        totalFat += nutrition.fat;
      }
    }

    const overallConfidence = validated.confidence || 0;
    const fallbackPayload = {
      success: true,
      analysis_id: `legacy-${Date.now().toString(36)}`,
      scan_mode: scanMode,
      food_detected: true,
      image_type: 'food',
      confidence: overallConfidence,
      needs_confirmation: overallConfidence < 0.6 || foodsWithNutrition.some((f) => f.confidence < 0.6),
      items: foodsWithNutrition,
      message: validated.message,
      nutrition_available: nutritionAvailable,
      warnings: isMlServiceConfigured()
        ? ['ML service is unavailable. Results use the built-in fallback estimate.']
        : ['ML service is not configured. Start it for depth, calibrated portion ranges and fibre data.'],
      total: {
        calories: totalCalories,
        protein: Math.round(totalProtein * 10) / 10,
        carbs: Math.round(totalCarbs * 10) / 10,
        fat: Math.round(totalFat * 10) / 10,
        fibre: 0,
        calorie_range: {
          low: Math.round(totalCalories * 0.8),
          high: Math.round(totalCalories * 1.25),
        },
      },
      pipeline_mode: 'builtin-fallback',
    };
    cacheAnalysis(cacheKey, fallbackPayload);
    (res as any)._pipelineMode = 'builtin-fallback';
    return res.json(fallbackPayload);
  } catch (error) {
    console.error('Analysis endpoint error:', error);
    const msg = error instanceof Error ? error.message : '';
    const isUpstream =
      msg.includes('Vision AI') || msg.includes('timed out') || msg.includes('authentication');
    return res.status(isUpstream ? 503 : 500).json({
      success: false,
      error: isUpstream ? msg : "Couldn't analyze this image. Please try again.",
    });
  }
});

// ============================================================
// FEEDBACK PROXY (to the ML service)
// ============================================================
// Receives user corrections from the app and forwards them to the ML
// service. The ML service API key never reaches the app.
app.post('/api/feedback', async (req: any, res) => {
  try {
    const body = req.body ?? {};
    const corrected = body.corrected;
    if (!corrected || typeof corrected !== 'object' || typeof corrected.name !== 'string' || !corrected.name.trim()) {
      return res.status(400).json({ success: false, error: 'A corrected food name is required.' });
    }
    if (!isMlServiceConfigured()) {
      return res.status(503).json({ success: false, error: 'Feedback service is not configured on this server.' });
    }
    const payload = {
      analysis_id: body.analysis_id,
      user_id: anonymousUserRef(req.headers.authorization),
      original: body.original,
      corrected: {
        name: corrected.name,
        grams: corrected.grams,
        ingredients: Array.isArray(corrected.ingredients) ? corrected.ingredients.slice(0, 20) : undefined,
        cooking_method: corrected.cooking_method,
        calories: corrected.calories,
        protein: corrected.protein,
        carbs: corrected.carbs,
        fat: corrected.fat,
      },
      weight_source: body.weight_source || 'guess',
      consent: body.consent === true,
      images: body.consent === true && Array.isArray(body.images) ? body.images.slice(0, 1) : undefined,
      app_version: body.app_version,
    };
    const result = await submitMlFeedback(payload);
    if (!result.ok || !result.json) {
      return res.status(502).json({ success: false, error: result.json?.detail || 'Could not save feedback.' });
    }
    return res.json(result.json);
  } catch (err) {
    console.error('Feedback endpoint error:', err);
    return res.status(500).json({ success: false, error: 'Could not save feedback.' });
  }
});

// Authentication routes (register/login/google/me/password reset/delete)
registerAuthRoutes(app);

// ============================================================
// STEP 11: HEALTH / ROOT
// ============================================================

/**
 * Health check endpoint
 */
app.get('/health', async (req, res) => {
  const mlHealth = await getMlServiceHealth();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    vision_provider: VISION_CONFIG.provider,
    models: VISION_CONFIG.models,
    ml_service_configured: isMlServiceConfigured(),
    ml_service: mlHealth,
    ml_service_url: getMlServiceConfig()?.url || null,
  });
});

/**
 * Root endpoint
 */
app.get('/', (req, res) => {
  res.json({ message: 'MacroSnapExpo Backend API is running' });
});

// ============================================================
// START THE SERVER
// ============================================================

// Listen on all interfaces so phones on the same Wi-Fi (Expo Go) can reach
// the backend. Set HOST=127.0.0.1 to restrict it to this computer only.
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`🚀 MacroSnapExpo Backend API running on ${HOST}:${PORT}`);
  console.log(`📡 Endpoint: POST http://localhost:${PORT}/api/analyze-food`);
  console.log(
    `🤖 Vision:   ${VISION_CONFIG.provider} models=[${VISION_CONFIG.models.join(', ')}] — real image analysis only, no demo mode`
  );
  console.log(
    `🔑 AI key:   format=${KEY_FORMAT} (sent via x-goog-api-key header)`
  );
  console.log(`🏥 Health:   GET http://localhost:${PORT}/health`);
});

export default app;
