/**
 * Runs the real-image analysis tests using the sample photos in
 * server/test-photos/ (burger, roti, biryani, laptop non-food).
 * Run with: node server/test-photos.mjs   (server must be running on :3001)
 */
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const photo = (name) => path.join(__dirname, 'test-photos', name);

process.env.TEST_IMAGE_BURGER ||= photo('burger.jpg');
process.env.TEST_IMAGE_ROTI ||= photo('roti.jpg');
process.env.TEST_IMAGE_BIRYANI ||= photo('biryani.jpg');
process.env.TEST_IMAGE_NONFOOD ||= photo('laptop.jpg');

await import('./test-analyze.mjs');
