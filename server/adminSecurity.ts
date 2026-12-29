import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';
import {
  ALL_CENTRAL_ADMIN_ROLES,
  verifyFirebaseAdminCaller,
  type AdminAuthVerificationFailure,
} from './intelligenceAuth.ts';
import { resolveProjectRoot } from './appPaths.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours in-memory validity
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 5;

const SIGNING_SECRET: string =
  (process.env.ADMIN_SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

interface ClaimedPasscodeRecord {
  version: 1;
  saltHex: string;
  hashHex: string;
  claimedByUid: string;
  claimedByEmail: string;
  claimedAt: string;
}

export interface AdminSessionTokenPayload {
  uid: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const failedAttemptStore = new Map<string, RateLimitEntry>();

function getPrimarySecurityFilePath(): string {
  return path.resolve(resolveProjectRoot(__dirname), 'data', 'admin-security.json');
}

function getFallbackSecurityFilePath(): string {
  return path.join(os.tmpdir(), 'edusphere-admin-security.json');
}

function readClaimedPasscodeRecord(): ClaimedPasscodeRecord | null {
  for (const candidate of [getPrimarySecurityFilePath(), getFallbackSecurityFilePath()]) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const raw = fs.readFileSync(candidate, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ClaimedPasscodeRecord>;
      if (
        parsed &&
        parsed.version === 1 &&
        typeof parsed.saltHex === 'string' &&
        typeof parsed.hashHex === 'string' &&
        parsed.saltHex.length >= 16 &&
        parsed.hashHex.length >= 64
      ) {
        return parsed as ClaimedPasscodeRecord;
      }
    } catch {
      // ignore corrupted/unreadable fallback and continue
    }
  }
  return null;
}

function writeClaimedPasscodeRecordAtomic(record: ClaimedPasscodeRecord): void {
  const serialized = JSON.stringify(record, null, 2);
  const pathsToTry = [getPrimarySecurityFilePath(), getFallbackSecurityFilePath()];
  let lastError: unknown;

  for (const targetPath of pathsToTry) {
    try {
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(targetPath, serialized, { encoding: 'utf-8', flag: 'wx', mode: 0o600 });
      return;
    } catch (err: any) {
      if (err?.code === 'EEXIST') {
        throw new Error('ADMIN_ALREADY_CLAIMED');
      }
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Unable to persist admin passcode record.');
}

function getConfiguredEnvPasscode(): string {
  return (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
}

function hashPasscodeScrypt(passcode: string, saltBuffer?: Buffer): { saltHex: string; hashHex: string } {
  const salt = saltBuffer ?? crypto.randomBytes(16);
  const derived = crypto.scryptSync(passcode, salt, 64);
  return {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
  };
}

function constantTimeEqualsPlaintext(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate, 'utf-8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf-8').digest();
  return crypto.timingSafeEqual(a, b);
}

function constantTimeEqualsScrypt(candidate: string, record: ClaimedPasscodeRecord): boolean {
  try {
    const salt = Buffer.from(record.saltHex, 'hex');
    const expectedHash = Buffer.from(record.hashHex, 'hex');
    const candidateHash = crypto.scryptSync(candidate, salt, expectedHash.length);
    if (candidateHash.length !== expectedHash.length) return false;
    return crypto.timingSafeEqual(candidateHash, expectedHash);
  } catch {
    return false;
  }
}

function getRateLimitKeys(req: Request, uid: string): string[] {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : '') ||
    req.ip ||
    'unknown';
  return [`uid:${uid}`, `ip:${ip}`];
}

function isRateLimited(keys: string[]): { limited: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  let maxRemainingMs = 0;

  for (const key of keys) {
    const entry = failedAttemptStore.get(key);
    if (!entry) continue;
    if (now >= entry.resetAt) {
      failedAttemptStore.delete(key);
      continue;
    }
    if (entry.count >= MAX_FAILED_ATTEMPTS) {
      maxRemainingMs = Math.max(maxRemainingMs, entry.resetAt - now);
    }
  }

  return {
    limited: maxRemainingMs > 0,
    retryAfterSeconds: Math.max(1, Math.ceil(maxRemainingMs / 1000)),
  };
}

function recordFailedAttempt(keys: string[]): void {
  const now = Date.now();
  for (const key of keys) {
    const existing = failedAttemptStore.get(key);
    if (!existing || now >= existing.resetAt) {
      failedAttemptStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    } else {
      existing.count += 1;
    }
  }
}

function clearFailedAttempts(keys: string[]): void {
  for (const key of keys) {
    failedAttemptStore.delete(key);
  }
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(`${normalized}${'='.repeat(pad)}`, 'base64');
}

export function issueAdminSessionToken(caller: {
  uid: string;
  email: string;
  role: string;
}): { token: string; expiresAt: number } {
  const iat = Date.now();
  const exp = iat + ADMIN_SESSION_TTL_MS;
  const payload: AdminSessionTokenPayload = {
    uid: caller.uid,
    email: caller.email,
    role: caller.role,
    iat,
    exp,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest();
  const sigB64 = toBase64Url(sig);
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: exp,
  };
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
  expectedUid: string
):
  | { ok: true; payload: AdminSessionTokenPayload }
  | { ok: false; reason: string } {
  const raw = String(token || '').trim();
  if (!raw || !raw.includes('.')) {
    return { ok: false, reason: 'Admin security gate session token is missing.' };
  }

  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'Malformed admin security session token.' };
  }

  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest();
  let providedSig: Buffer;
  try {
    providedSig = fromBase64Url(sigB64);
  } catch {
    return { ok: false, reason: 'Invalid admin session signature encoding.' };
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return { ok: false, reason: 'Admin session signature verification failed.' };
  }

  try {
    const parsed = JSON.parse(fromBase64Url(payloadB64).toString('utf-8')) as AdminSessionTokenPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.role !== 'string'
    ) {
      return { ok: false, reason: 'Invalid admin session payload.' };
    }
    if (parsed.uid !== expectedUid) {
      return { ok: false, reason: 'Admin session token does not match the signed-in account.' };
    }
    if (!ALL_CENTRAL_ADMIN_ROLES.has(parsed.role)) {
      return { ok: false, reason: 'Admin session role is not authorized.' };
    }
    if (Date.now() >= parsed.exp) {
      return { ok: false, reason: 'Admin console session expired. Please unlock the Admin Gate again.' };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, reason: 'Could not decode admin session token.' };
  }
}

function respondAuthFailure(res: Response, failure: AdminAuthVerificationFailure): void {
  res.status(failure.status).json({
    ok: false,
    error: failure.error,
  });
}

export async function handleAdminAuthStatus(req: Request, res: Response): Promise<void> {
  const authResult = await verifyFirebaseAdminCaller(req, ALL_CENTRAL_ADMIN_ROLES);
  if (!authResult.ok) {
    respondAuthFailure(res, authResult);
    return;
  }

  const envConfigured = Boolean(getConfiguredEnvPasscode());
  const claimed = !envConfigured && Boolean(readClaimedPasscodeRecord());
  const mode = envConfigured ? 'env_configured' : claimed ? 'claimed' : 'needs_setup';

  res.json({
    ok: true,
    mode,
    uid: authResult.caller.uid,
    email: authResult.caller.email,
    role: authResult.caller.role,
  });
}

export async function handleAdminAuthSetup(req: Request, res: Response): Promise<void> {
  const authResult = await verifyFirebaseAdminCaller(req, ALL_CENTRAL_ADMIN_ROLES);
  if (!authResult.ok) {
    respondAuthFailure(res, authResult);
    return;
  }

  if (getConfiguredEnvPasscode() || readClaimedPasscodeRecord()) {
    res.status(409).json({
      ok: false,
      error: 'An admin security passcode is already configured. Please verify your existing passcode.',
    });
    return;
  }

  const body = (req.body || {}) as { passcode?: unknown };
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

  if (passcode.length < 8 || passcode.length > 128) {
    res.status(400).json({
      ok: false,
      error: 'Admin security passcode must be between 8 and 128 characters.',
    });
    return;
  }

  const { saltHex, hashHex } = hashPasscodeScrypt(passcode);
  const record: ClaimedPasscodeRecord = {
    version: 1,
    saltHex,
    hashHex,
    claimedByUid: authResult.caller.uid,
    claimedByEmail: authResult.caller.email,
    claimedAt: new Date().toISOString(),
  };

  try {
    writeClaimedPasscodeRecordAtomic(record);
  } catch (err: any) {
    if (err?.message === 'ADMIN_ALREADY_CLAIMED') {
      res.status(409).json({
        ok: false,
        error: 'An admin security passcode has already been claimed. Enter your passcode to unlock.',
      });
      return;
    }
    res.status(500).json({
      ok: false,
      error: 'Unable to store admin passcode configuration on the server.',
    });
    return;
  }

  const session = issueAdminSessionToken(authResult.caller);
  res.json({
    ok: true,
    adminToken: session.token,
    expiresAt: session.expiresAt,
    uid: authResult.caller.uid,
    email: authResult.caller.email,
    role: authResult.caller.role,
  });
}

export async function handleAdminAuthVerify(req: Request, res: Response): Promise<void> {
  const authResult = await verifyFirebaseAdminCaller(req, ALL_CENTRAL_ADMIN_ROLES);
  if (!authResult.ok) {
    respondAuthFailure(res, authResult);
    return;
  }

  const limitKeys = getRateLimitKeys(req, authResult.caller.uid);
  const rateCheck = isRateLimited(limitKeys);
  if (rateCheck.limited) {
    res.status(429).json({
      ok: false,
      error: `Too many incorrect passcode attempts. Please wait ${rateCheck.retryAfterSeconds} seconds before trying again.`,
    });
    return;
  }

  const body = (req.body || {}) as { passcode?: unknown };
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({
      ok: false,
      error: 'Admin security passcode is required.',
    });
    return;
  }

  const envPasscode = getConfiguredEnvPasscode();
  let matched = false;

  if (envPasscode) {
    matched = constantTimeEqualsPlaintext(passcode, envPasscode);
  } else {
    const claimed = readClaimedPasscodeRecord();
    if (!claimed) {
      res.status(409).json({
        ok: false,
        needsSetup: true,
        error: 'Admin security passcode has not been initialized yet.',
      });
      return;
    }
    matched = constantTimeEqualsScrypt(passcode, claimed);
  }

  if (!matched) {
    recordFailedAttempt(limitKeys);
    res.status(401).json({
      ok: false,
      error: 'Incorrect admin security passcode.',
    });
    return;
  }

  clearFailedAttempts(limitKeys);
  const session = issueAdminSessionToken(authResult.caller);
  res.json({
    ok: true,
    adminToken: session.token,
    expiresAt: session.expiresAt,
    uid: authResult.caller.uid,
    email: authResult.caller.email,
    role: authResult.caller.role,
  });
}
