/**
 * Integration tests for auth + API validation.
 * Run with: node server/test-api.mjs   (server must be running on :3001)
 * Uses a unique test email and deletes the account at the end.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.API_BASE_URL || 'http://localhost:3001';
const results = [];
function record(name, pass, detail = '') {
  results.push({ name, pass });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function req(method, p, body, token) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* ignore */
  }
  return { status: res.status, json };
}

async function main() {
  const health = await req('GET', '/health');
  record('health OK', health.status === 200 && health.json?.status === 'ok', `models=${(health.json?.models || []).join(',')}`);

  const email = `test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'TestPass123';

  const reg = await req('POST', '/api/auth/register', { email, password, name: 'Test User' });
  record('register creates account + token', reg.status === 201 && !!reg.json?.token && reg.json?.user?.email === email, `HTTP ${reg.status}`);
  const token = reg.json?.token;

  const dup = await req('POST', '/api/auth/register', { email, password, name: 'Test User' });
  record('duplicate register rejected (409)', dup.status === 409, `HTTP ${dup.status}`);

  const badPw = await req('POST', '/api/auth/login', { email, password: 'WrongPassword' });
  record('wrong password rejected (401)', badPw.status === 401, `HTTP ${badPw.status}`);

  const login = await req('POST', '/api/auth/login', { email: email.toUpperCase(), password });
  record('login works (case-insensitive email)', login.status === 200 && !!login.json?.token, `HTTP ${login.status}`);

  const me = await req('GET', '/api/auth/me', undefined, token);
  record('GET /me returns user', me.status === 200 && me.json?.user?.email === email, `HTTP ${me.status}`);

  const noAuth = await req('GET', '/api/auth/me');
  record('GET /me without token is 401', noAuth.status === 401, `HTTP ${noAuth.status}`);

  const patch = await req('PATCH', '/api/auth/me', { name: 'Renamed User' }, token);
  record('PATCH /me updates name', patch.status === 200 && patch.json?.user?.name === 'Renamed User');

  const wrongChange = await req('POST', '/api/auth/change-password', { currentPassword: 'nope', newPassword: 'NewPass123' }, token);
  record('change-password rejects wrong current password', wrongChange.status === 401, `HTTP ${wrongChange.status}`);

  const change = await req('POST', '/api/auth/change-password', { currentPassword: password, newPassword: 'NewPass123' }, token);
  record('change-password succeeds', change.status === 200, `HTTP ${change.status}`);

  const forgot = await req('POST', '/api/auth/forgot-password', { email });
  const code = forgot.json?.devCode;
  record('forgot-password returns success (+ devCode in dev)', forgot.status === 200 && !!code, `HTTP ${forgot.status}`);

  const unknownForgot = await req('POST', '/api/auth/forgot-password', { email: 'nobody_here@example.com' });
  record('forgot-password does not reveal unknown email', unknownForgot.status === 200 && unknownForgot.json?.devCode === undefined);

  const badReset = await req('POST', '/api/auth/reset-password', { email, code: '000000', newPassword: 'ResetPass123' });
  record('reset-password rejects wrong code', badReset.status === 400, `HTTP ${badReset.status}`);

  const reset = await req('POST', '/api/auth/reset-password', { email, code, newPassword: 'ResetPass123' });
  record('reset-password succeeds with code', reset.status === 200, `HTTP ${reset.status}`);

  const loginNew = await req('POST', '/api/auth/login', { email, password: 'ResetPass123' });
  record('login works with reset password', loginNew.status === 200 && !!loginNew.json?.token, `HTTP ${loginNew.status}`);

  const googleNoToken = await req('POST', '/api/auth/google', { email, name: 'Spoofed' });
  record('google sign-in rejects missing idToken (no spoofing)', googleNoToken.status === 400, `HTTP ${googleNoToken.status}`);

  const googleBadToken = await req('POST', '/api/auth/google', { idToken: 'not-a-real-google-token' });
  record('google sign-in rejects invalid idToken', googleBadToken.status === 401, `HTTP ${googleBadToken.status}`);

  // Persistence file must only contain hashes, never plaintext passwords.
  const usersFile = path.join(__dirname, 'data', 'users.json');
  const raw = fs.existsSync(usersFile) ? fs.readFileSync(usersFile, 'utf8') : '';
  record('users persisted to disk with hashed passwords', raw.includes(email) && raw.includes('passwordHash') && !raw.includes('ResetPass123') && !raw.includes(password));

  // Analysis endpoint validation (no vision call needed)
  const noImage = await req('POST', '/api/analyze-food', {});
  record('analyze-food rejects missing image (400)', noImage.status === 400 && noImage.json?.success === false, `HTTP ${noImage.status}`);

  const tiny = await req('POST', '/api/analyze-food', { image: 'abc' });
  record('analyze-food rejects tiny payload (400)', tiny.status === 400 && tiny.json?.success === false, `HTTP ${tiny.status}`);

  const del = await req('DELETE', '/api/auth/me', undefined, loginNew.json?.token);
  record('DELETE /me deletes account', del.status === 200, `HTTP ${del.status}`);
  const afterDelete = await req('GET', '/api/auth/me', undefined, token);
  record('deleted account token is no longer valid', afterDelete.status === 404 || afterDelete.status === 401, `HTTP ${afterDelete.status}`);

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} API tests passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(2);
});
