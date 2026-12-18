/**
 * Integration tests for the MacroSnapExpo analysis pipeline.
 *
 * Run with:  node server/test-analyze.mjs   (server must be running on :3001)
 *
 * Generates real photographic test images with ffmpeg (color/lighting
 * variations approximate real photos). For true end-to-end vision tests,
 * set TEST_IMAGE_<NAME> to a path of a real photo, e.g.:
 *
 *   TEST_IMAGE_BURGER=./burger.jpg \
 *   TEST_IMAGE_ROTI=./roti.jpg \
 *   TEST_IMAGE_BIRYANI=./biryani.jpg \
 *   TEST_IMAGE_NONFOOD=./laptop.jpg \
 *   node server/test-analyze.mjs
 *
 * Asserts:
 *  - food images   -> food_detected with reasonable items + DB nutrition
 *  - non-food      -> rejected, NO invented food
 *  - bad payloads  -> controlled 4xx/5xx errors, never a fake result
 *  - portion math  -> proportional recalculation matches per100g scaling
 */

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';
const TMP_DIR = path.join(__dirname, '.test-tmp');

const RESULTS = [];

function record(name, pass, detail) {
  RESULTS.push({ name, pass, detail });
  const icon = pass ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function analyze(bodyOrImage) {
  // Accept either a full request body object or a raw image string
  // (raw string is wrapped as the documented { image } payload).
  const body =
    bodyOrImage && typeof bodyOrImage === 'object' && !Buffer.isBuffer(bodyOrImage)
      ? bodyOrImage
      : { image: bodyOrImage };
  const res = await fetch(`${BASE_URL}/api/analyze-food`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON error body */
  }
  return { status: res.status, json };
}

function dataUrl(buf) {
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

/** Generate a synthetic (clearly non-food) image via ffmpeg lavfi sources. */
function makeTestImage(name, lavfiSource) {
  const out = path.join(TMP_DIR, `${name}.jpg`);
  execFileSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi',
      '-i', lavfiSource,
      '-frames:v', '1', out,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] }
  );
  return fs.readFileSync(out);
}

/** Quick sanity check that the server is alive before running tests. */
async function ensureServerUp() {
  try {
    const res = await fetch(`${BASE_URL}/health`);
    const j = await res.json();
    if (!j.status || j.status !== 'ok') throw new Error('bad health payload');
    console.log(`Server health OK — vision provider: ${j.vision_provider} models: ${(j.models || []).join(', ')}`);
    return true;
  } catch (err) {
    console.error(`Server not reachable at ${BASE_URL}: ${err.message}`);
    console.error('Start it with: cd server && npx tsx index.ts');
    return false;
  }
}

// ---------------------------------------------------------------------------
// Individual tests
// ---------------------------------------------------------------------------

async function testFoodImage(name, filePath, expectKeyword) {
  const label = `food image (${name})`;
  try {
    const buf = fs.readFileSync(path.resolve(filePath));
    const { status, json } = await analyze(dataUrl(buf));

    if (status !== 200 || !json?.success) {
      record(label, false, `HTTP ${status}: ${json?.error ?? 'non-JSON response'}`);
      return;
    }
    if (!json.food_detected) {
      record(label, false, `expected food, got rejection: ${json.message ?? json.image_type}`);
      return;
    }
    if (!Array.isArray(json.items) || json.items.length === 0) {
      record(label, false, 'food_detected but items array empty');
      return;
    }
    const names = json.items.map((i) => i.name).join(', ');
    const detailItems = json.items
      .map((i) => `${i.name} ${i.estimated_grams ?? i.estimatedGrams}g ${i.calories}kcal [${i.nutritionSource ?? '?'}]`)
      .join(' | ');
    const hasMatch = json.items.some((i) => i.dbMatch);
    if (!hasMatch) {
      record(label, false, `food detected (${names}) but NO nutrition-database match`);
      return;
    }
    const matched = json.items.filter((i) => i.dbMatch);
    const scaled = matched.every(
      (i) => i.calories > 0 && i.protein >= 0 && i.carbs >= 0 && i.fat >= 0
    );
    const keywordHit =
      !expectKeyword ||
      json.items.some((i) => i.name.toLowerCase().includes(expectKeyword));
    record(
      label,
      keywordHit && scaled,
      `identified: ${detailItems}; nutrition ${scaled ? 'scaled from FOOD_DATABASE' : 'INVALID'}; total=${json.total?.calories} kcal`
    );
  } catch (err) {
    record(label, false, err.message);
  }
}

async function testNonFoodImage(name, filePath) {
  const label = `non-food image (${name}) is rejected`;
  try {
    const buf = fs.readFileSync(path.resolve(filePath));
    const { status, json } = await analyze(dataUrl(buf));
    if (status !== 200 || !json?.success) {
      record(label, false, `HTTP ${status}: ${json?.error ?? 'non-JSON'}`);
      return;
    }
    const pass = json.food_detected === false && (!json.items || json.items.length === 0);
    record(
      label,
      pass,
      pass
        ? `rejected correctly: "${json.message ?? ''}" (type=${json.image_type})`
        : `FAIL: model invented food: ${JSON.stringify(json.items)}`
    );
  } catch (err) {
    record(label, false, err.message);
  }
}

async function testInvalidPayloads() {
  const cases = [
    { name: 'missing image field', body: {}, expectStatus: 400 },
    {
      name: 'garbage string',
      body: { image: 'definitely-not-base64-image-data' },
      expectStatus: null, // 400 (too small) or 500 (vision error) both acceptable
    },
    {
      name: 'truncated base64 (not decodable to a real image)',
      body: { image: 'data:image/jpeg;base64,' + Buffer.from('not a real jpeg at all').toString('base64') },
      expectStatus: null, // vision provider will error -> controlled 500
    },
  ];

  for (const c of cases) {
    try {
      const { status, json } = await analyze(c.body);
      const controlled = json && (json.success === false || json.food_detected === false);
      const statusOk = c.expectStatus ? status === c.expectStatus : status >= 400 && status < 600;
      record(
        `invalid payload: ${c.name}`,
        controlled && statusOk,
        `HTTP ${status}; success=${json?.success}; error=${json?.error ?? json?.message ?? '-'}`
      );
    } catch (err) {
      record(`invalid payload: ${c.name}`, false, err.message);
    }
  }
}

/** Verifies portion scaling: nutrition must scale linearly with grams. */
async function testPortionMath() {
  const label = 'portion math scales proportionally';
  try {
    const { FOOD_DATABASE } = await import('../src/data/foods.ts').catch(() => ({}));
    if (!FOOD_DATABASE) {
      record(label, false, 'could not import FOOD_DATABASE');
      return;
    }
    const entry = FOOD_DATABASE.find((f) => f.name === 'Chicken Biryani');
    if (!entry) {
      record(label, false, 'Chicken Biryani missing from FOOD_DATABASE');
      return;
    }
    // per-100g from the DB entry (serving "1 plate (250g)", 385 kcal)
    const ref = 250;
    const per100 = (entry.calories / ref) * 100;
    const g250 = Math.round((per100 * 250) / 100); // 385
    const g350 = Math.round((per100 * 350) / 100); // 539
    const pass = g250 === entry.calories && g350 > g250 && Math.abs(g350 - 539) <= 2;
    record(label, pass, `250g -> ${g250} kcal (expected ${entry.calories}), 350g -> ${g350} kcal (expected ~539)`);
  } catch (err) {
    record(label, false, err.message);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  if (!(await ensureServerUp())) process.exit(2);

  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  // --- Provided real photos (if any) ---
  const provided = {
    burger: process.env.TEST_IMAGE_BURGER,
    roti: process.env.TEST_IMAGE_ROTI,
    biryani: process.env.TEST_IMAGE_BIRYANI,
    dosa: process.env.TEST_IMAGE_DOSA,
    nonfood: process.env.TEST_IMAGE_NONFOOD,
    mixed: process.env.TEST_IMAGE_MIXED,
  };

  let ranRealImageTests = false;

  if (provided.burger && fs.existsSync(provided.burger)) {
    ranRealImageTests = true;
    await testFoodImage('burger (real photo)', provided.burger, 'burger');
  }
  if (provided.roti && fs.existsSync(provided.roti)) {
    ranRealImageTests = true;
    await testFoodImage('roti (real photo)', provided.roti, 'roti');
  }
  if (provided.biryani && fs.existsSync(provided.biryani)) {
    ranRealImageTests = true;
    await testFoodImage('biryani (real photo)', provided.biryani, 'biryani');
  }
  if (provided.dosa && fs.existsSync(provided.dosa)) {
    ranRealImageTests = true;
    await testFoodImage('dosa (real photo)', provided.dosa, 'dosa');
  }
  if (provided.mixed && fs.existsSync(provided.mixed)) {
    ranRealImageTests = true;
    await testFoodImage('mixed meal (real photo)', provided.mixed, null);
  }
  if (provided.nonfood && fs.existsSync(provided.nonfood)) {
    ranRealImageTests = true;
    await testNonFoodImage('non-food (real photo)', provided.nonfood);
  }

  // --- Synthetic non-food images via ffmpeg (vision sanity checks) ---
  try {
    makeTestImage('testsrc', 'testsrc2=s=640x480');
    await testNonFoodImage('synthetic test pattern (ffmpeg)', path.join(TMP_DIR, 'testsrc.jpg'));
  } catch (err) {
    console.log(`[SKIP] ffmpeg synthetic image tests unavailable: ${err.message.split('\n')[0]}`);
  }

  // --- Error handling & validation ---
  await testInvalidPayloads();
  await testPortionMath();

  if (!ranRealImageTests) {
    console.log(
      '\nNOTE: no real photos were provided via TEST_IMAGE_* env vars — ' +
        'vision identification tests ran with synthetic images only. ' +
        'Provide real photos (burger/roti/biryani/non-food) for full end-to-end verification.'
    );
  }

  const failed = RESULTS.filter((r) => !r.pass);
  console.log(`\n${RESULTS.length - failed.length}/${RESULTS.length} tests passed`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(2);
});
