/**
 * Integration test: Node backend -> Python ML service.
 *
 * Requires:
 *   1. ml-service running on 127.0.0.1:8010 with ML_SERVICE_API_KEY
 *   2. Node server running with ML_SERVICE_URL + ML_SERVICE_API_KEY
 * Run: node server/test-ml-integration.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.API_BASE_URL || 'http://127.0.0.1:3002';
const IMAGE = process.env.TEST_IMAGE || path.join(__dirname, '..', '.cloud-attachments', '9eb8142d5ac0782005fba4c82b093f18c58d76a675f901d0d1144c8538065571.png');
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
};
const post = async (p, body) => {
  const res = await fetch(`${BASE}${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* ignore */ }
  return { status: res.status, json };
};

async function main() {
  if (!fs.existsSync(IMAGE)) {
    console.error(`Test image missing: ${IMAGE}`);
    process.exit(2);
  }
  const image = fs.readFileSync(IMAGE).toString('base64');

  const healthRes = await fetch(`${BASE}/health`);
  const health = await healthRes.json();
  record('health reports ML service configured', health.ml_service_configured === true && health.ml_service?.status === 'ok');

  const quick = await post('/api/analyze-food', { image, scan_mode: 'quick' });
  const item = quick.json?.items?.[0];
  record('quick scan returns 200 through ML service', quick.status === 200 && quick.json?.pipeline_mode === 'ml-service', `HTTP ${quick.status}, mode=${quick.json?.pipeline_mode}`);
  record('quick scan detects food with an analysis id', quick.json?.food_detected === true && typeof quick.json?.analysis_id === 'string');
  record('item has a weight range', typeof item?.weight_range?.low_g === 'number' && typeof item?.weight_range?.high_g === 'number', JSON.stringify(item?.weight_range));
  record('item has portion confidence and scale source', typeof item?.portion_confidence === 'number' && typeof item?.scale_source === 'string', `${item?.portion_confidence} ${item?.scale_source}`);
  record('item has fibre and per-100g values', typeof item?.fibre === 'number' && typeof item?.per_100g?.calories === 'number');
  record('total includes fibre and calorie range', typeof quick.json?.total?.fibre === 'number' && typeof quick.json?.total?.calorie_range?.high === 'number');
  record('pipeline timings are present', typeof quick.json?.pipeline?.timings_ms?.total_ms === 'number');

  const exact = await post('/api/analyze-food', { image, scan_mode: 'exact', measured_grams: 213 });
  const exactItem = exact.json?.items?.[0];
  record('exact scan uses the measured weight', exact.status === 200 && exactItem?.estimated_grams === 213 && exactItem?.scale_source === 'measured', `HTTP ${exact.status}, ${exactItem?.estimated_grams}g ${exactItem?.scale_source}`);
  record('exact scan calorie math uses 213 g', exactItem?.calories === Math.round(64.7 * 2.13), `${exactItem?.calories} kcal`);
  record('exact range is exact', exactItem?.weight_range?.low_g === 213 && exactItem?.weight_range?.high_g === 213);

  const missingWeight = await post('/api/analyze-food', { image, scan_mode: 'exact' });
  record('exact mode without weight is rejected', missingWeight.status === 400, `HTTP ${missingWeight.status}`);

  const tooMany = await post('/api/analyze-food', { images: [image, image, image, image] });
  record('more than 3 images is rejected', tooMany.status === 400, `HTTP ${tooMany.status}`);

  const feedback = await post('/api/feedback', {
    analysis_id: quick.json?.analysis_id,
    original: { name: item?.foodName, grams: item?.estimated_grams },
    corrected: { name: 'Apple', grams: 180, cooking_method: 'raw' },
    weight_source: 'scale',
    consent: false,
    images: [image],
  });
  record('feedback proxy accepts a correction', feedback.status === 200 && feedback.json?.success === true, `HTTP ${feedback.status}`);
  record('feedback without consent stores no image', feedback.json?.images_saved === 0);

  const badFeedback = await post('/api/feedback', { corrected: { grams: 100 } });
  record('feedback requires a corrected name', badFeedback.status === 400, `HTTP ${badFeedback.status}`);

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} ML integration tests passed`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exitCode = 2;
});
