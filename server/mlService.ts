/**
 * Client for the external Python ML service (ml-service/).
 *
 * The Node backend stays the public API for the app. It forwards analysis and
 * feedback requests to the FastAPI ML service when ML_SERVICE_URL is set, and
 * keeps the shared secret (ML_SERVICE_API_KEY) on the server side.
 *
 * If the ML service is not configured or fails, callers fall back to the
 * built-in Gemini + FOOD_DATABASE pipeline.
 */
import crypto from 'crypto';

export interface MlAnalyzeInput {
  images: string[];
  scanMode?: 'quick' | 'precision' | 'exact';
  measuredGrams?: number;
  referenceObject?: Record<string, unknown>;
  arMeasurement?: Record<string, unknown>;
}

export function getMlServiceConfig(): { url: string; apiKey: string } | null {
  const url = (process.env.ML_SERVICE_URL || '').trim().replace(/\/+$/, '');
  if (!url) return null;
  return { url, apiKey: (process.env.ML_SERVICE_API_KEY || '').trim() };
}

export function isMlServiceConfigured(): boolean {
  return getMlServiceConfig() !== null;
}

async function mlFetch(path: string, body: unknown, timeoutMs = 240000): Promise<{ ok: boolean; status: number; json: any }> {
  const cfg = getMlServiceConfig();
  if (!cfg) return { ok: false, status: 0, json: null };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.url}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { 'X-API-Key': cfg.apiKey } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeWithMlService(input: MlAnalyzeInput): Promise<any | null> {
  const cfg = getMlServiceConfig();
  if (!cfg) return null;
  const body: Record<string, unknown> = {
    images: input.images,
    scan_mode: input.scanMode || 'quick',
  };
  if (input.measuredGrams !== undefined) body.measured_grams = input.measuredGrams;
  if (input.referenceObject) body.reference_object = input.referenceObject;
  if (input.arMeasurement) body.ar_measurement = input.arMeasurement;

  const res = await mlFetch('/v1/analyze', body);
  if (!res.ok || !res.json) {
    const detail = res.json?.detail || res.json?.error || `HTTP ${res.status}`;
    throw new Error(`ML service analysis failed: ${detail}`);
  }
  return res.json;
}

export async function getMlServiceHealth(): Promise<Record<string, unknown> | null> {
  const cfg = getMlServiceConfig();
  if (!cfg) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${cfg.url}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function submitMlFeedback(payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; json: any }> {
  const res = await mlFetch('/v1/feedback', payload, 60000);
  return res;
}

/** Stable anonymous user key derived from a bearer token (never stores the token). */
export function anonymousUserRef(authHeader?: string): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return crypto.createHash('sha256').update(authHeader.slice(7)).digest('hex').slice(0, 12);
}
