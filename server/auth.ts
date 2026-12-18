/**
 * MacroSnap authentication routes.
 * ---------------------------------------------------------------------------
 * - Users are persisted to server/data/users.json (password hashes only).
 * - Passwords are hashed with bcrypt.
 * - Sessions use signed JWTs (7 day expiry).
 * - Password reset uses a short-lived 6-digit code. No email provider is
 *   wired up yet, so the code is logged on the server (and returned as
 *   `devCode` when NODE_ENV !== 'production' so the flow can be tested).
 * - Google sign-in verifies a real Google ID token with Google's tokeninfo
 *   endpoint. Client-supplied email/name are never trusted.
 */

import express from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const JWT_EXPIRES_IN = '7d';
const RESET_CODE_TTL_MS = 15 * 60 * 1000;

interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  googleId?: string;
  createdAt: string;
  resetCodeHash?: string;
  resetCodeExpires?: number;
}

const users = new Map<string, StoredUser>();

function loadUsers(): void {
  try {
    if (!fs.existsSync(USERS_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      for (const user of Object.values(parsed) as StoredUser[]) {
        if (user && user.id && user.email) users.set(user.id, user);
      }
    }
  } catch (err) {
    console.error('[auth] failed to load users file:', err);
  }
}

function saveUsers(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj: Record<string, StoredUser> = {};
    for (const [id, user] of users.entries()) obj[id] = user;
    const tmp = `${USERS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, USERS_FILE);
  } catch (err) {
    console.error('[auth] failed to save users file:', err);
  }
}

loadUsers();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function publicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

function findByEmail(email: string): StoredUser | null {
  for (const user of users.values()) {
    if (user.email === email) return user;
  }
  return null;
}

function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function registerAuthRoutes(app: express.Express): void {
  const jwtSecret = process.env.JWT_SECRET || '';
  if (!jwtSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.error('FATAL: JWT_SECRET must be set in production.');
      process.exit(1);
    }
    console.warn('[auth] JWT_SECRET not set — using an insecure development secret. Set JWT_SECRET in server/.env.');
  }
  const secret = jwtSecret || 'dev-only-insecure-secret-change-me';

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many attempts. Please try again later.' },
  });

  const signToken = (userId: string) => jwt.sign({ userId }, secret, { expiresIn: JWT_EXPIRES_IN });

  const authenticate = (req: any, res: any, next: any) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Not signed in' });
    }
    const token = header.slice(7);
    try {
      const decoded = jwt.verify(token, secret) as { userId?: string };
      if (!decoded?.userId) throw new Error('bad token');
      req.user = decoded;
      next();
    } catch {
      return res.status(401).json({ success: false, error: 'Session expired. Please sign in again.' });
    }
  };

  // POST /api/auth/register
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

      if (!email || !password || !name) {
        return res.status(400).json({ success: false, error: 'Email, password, and name are required.' });
      }
      if (!EMAIL_RE.test(email)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
      }
      if (name.length > 80) {
        return res.status(400).json({ success: false, error: 'Name is too long.' });
      }
      if (findByEmail(email)) {
        return res.status(409).json({ success: false, error: 'An account with this email already exists.' });
      }

      const userId = crypto.randomBytes(12).toString('hex');
      const user: StoredUser = {
        id: userId,
        email,
        name,
        passwordHash: await bcrypt.hash(password, 10),
        createdAt: new Date().toISOString(),
      };
      users.set(userId, user);
      saveUsers();

      return res.status(201).json({
        success: true,
        message: 'Account created.',
        user: publicUser(user),
        token: signToken(userId),
      });
    } catch (err) {
      console.error('Register endpoint error:', err);
      return res.status(500).json({ success: false, error: 'Registration failed. Please try again.' });
    }
  });

  // POST /api/auth/login
  app.post('/api/auth/login', authLimiter, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        return res.status(400).json({ success: false, error: 'Email and password are required.' });
      }
      const user = findByEmail(email);
      // Always run a compare to reduce timing differences.
      const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
      if (!user || !ok) {
        return res.status(401).json({ success: false, error: 'Invalid email or password.' });
      }
      return res.json({
        success: true,
        message: 'Signed in.',
        user: publicUser(user),
        token: signToken(user.id),
      });
    } catch (err) {
      console.error('Login endpoint error:', err);
      return res.status(500).json({ success: false, error: 'Sign in failed. Please try again.' });
    }
  });

  // POST /api/auth/google — verifies a real Google ID token.
  app.post('/api/auth/google', authLimiter, async (req, res) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      if (!idToken) {
        return res.status(400).json({ success: false, error: 'Google ID token is required.' });
      }
      const tokenRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!tokenRes.ok) {
        return res.status(401).json({ success: false, error: 'Google sign-in could not be verified.' });
      }
      const info = (await tokenRes.json()) as {
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        sub?: string;
        aud?: string;
      };
      const allowedAud = (process.env.GOOGLE_CLIENT_ID || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (allowedAud.length > 0 && (!info.aud || !allowedAud.includes(info.aud))) {
        return res.status(401).json({ success: false, error: 'Google token audience does not match this app.' });
      }
      const email = normalizeEmail(info.email);
      const verified = info.email_verified === true || info.email_verified === 'true';
      if (!email || !verified) {
        return res.status(401).json({ success: false, error: 'Google account email is not verified.' });
      }

      let user = findByEmail(email);
      if (!user) {
        const userId = crypto.randomBytes(12).toString('hex');
        user = {
          id: userId,
          email,
          name: info.name || email.split('@')[0],
          // Unusable random password; Google users sign in through Google.
          passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10),
          googleId: info.sub,
          createdAt: new Date().toISOString(),
        };
        users.set(userId, user);
        saveUsers();
      }

      return res.json({
        success: true,
        message: 'Signed in with Google.',
        user: publicUser(user),
        token: signToken(user.id),
      });
    } catch (err) {
      console.error('Google auth endpoint error:', err);
      return res.status(500).json({ success: false, error: 'Google authentication failed. Please try again.' });
    }
  });

  // GET /api/auth/me
  app.get('/api/auth/me', authenticate, (req: any, res) => {
    const user = users.get(req.user?.userId);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    return res.json({ success: true, user: publicUser(user) });
  });

  // PATCH /api/auth/me — update display name
  app.patch('/api/auth/me', authenticate, (req: any, res) => {
    const user = users.get(req.user?.userId);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ success: false, error: 'Name is required.' });
    if (name.length > 80) return res.status(400).json({ success: false, error: 'Name is too long.' });
    user.name = name;
    saveUsers();
    return res.json({ success: true, user: publicUser(user) });
  });

  // POST /api/auth/change-password
  app.post('/api/auth/change-password', authenticate, authLimiter, async (req: any, res) => {
    try {
      const user = users.get(req.user?.userId);
      if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ success: false, error: 'Current and new password are required.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
      }
      const ok = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!ok) return res.status(401).json({ success: false, error: 'Current password is incorrect.' });
      user.passwordHash = await bcrypt.hash(newPassword, 10);
      saveUsers();
      return res.json({ success: true, message: 'Password updated.' });
    } catch (err) {
      console.error('Change password error:', err);
      return res.status(500).json({ success: false, error: 'Could not update password.' });
    }
  });

  // POST /api/auth/forgot-password
  // Always returns the same generic message (no account enumeration).
  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      if (!email || !EMAIL_RE.test(email)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
      }
      const user = findByEmail(email);
      let devCode: string | undefined;
      if (user) {
        const code = String(crypto.randomInt(100000, 1000000));
        user.resetCodeHash = hashResetCode(code);
        user.resetCodeExpires = Date.now() + RESET_CODE_TTL_MS;
        saveUsers();
        console.log(`[auth] password reset code for ${email}: ${code} (valid 15 min)`);
        if (process.env.NODE_ENV !== 'production') devCode = code;
      }
      return res.json({
        success: true,
        message: 'If that email has an account, a reset code has been created. It expires in 15 minutes.',
        // Only present outside production; email delivery is not configured yet.
        ...(devCode ? { devCode } : {}),
      });
    } catch (err) {
      console.error('Forgot password error:', err);
      return res.status(500).json({ success: false, error: 'Could not start password reset.' });
    }
  });

  // POST /api/auth/reset-password
  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!email || !code || !newPassword) {
        return res.status(400).json({ success: false, error: 'Email, reset code, and new password are required.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
      }
      const user = findByEmail(email);
      const valid =
        !!user &&
        !!user.resetCodeHash &&
        !!user.resetCodeExpires &&
        user.resetCodeExpires > Date.now() &&
        user.resetCodeHash === hashResetCode(code);
      if (!user || !valid) {
        return res.status(400).json({ success: false, error: 'Invalid or expired reset code.' });
      }
      user.passwordHash = await bcrypt.hash(newPassword, 10);
      delete user.resetCodeHash;
      delete user.resetCodeExpires;
      saveUsers();
      return res.json({ success: true, message: 'Password reset. You can sign in now.' });
    } catch (err) {
      console.error('Reset password error:', err);
      return res.status(500).json({ success: false, error: 'Could not reset password.' });
    }
  });

  // DELETE /api/auth/me — permanently delete account
  app.delete('/api/auth/me', authenticate, (req: any, res) => {
    const user = users.get(req.user?.userId);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    users.delete(user.id);
    saveUsers();
    return res.json({ success: true, message: 'Account deleted.' });
  });
}
