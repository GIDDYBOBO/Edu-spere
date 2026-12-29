import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { resolveProjectRoot } from './appPaths.ts';
import { verifyAdminSessionToken } from './adminSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'oluwatg@gmail.com';
export const ALLOWED_INTELLIGENCE_ROLES = new Set(['super_admin', 'editor']);
export const ALL_CENTRAL_ADMIN_ROLES = new Set(['super_admin', 'verification_admin', 'editor']);

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfigFile(): FirebaseConfigFile {
  try {
    const configPath = path.resolve(resolveProjectRoot(__dirname), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigFile;
    }
  } catch {
    // ignore
  }
  return {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
    firestoreDatabaseId: process.env.VITE_FIREBASE_DATABASE_ID,
  };
}

function getFirebaseAdminAuth() {
  const cfg = loadFirebaseConfigFile();
  if (!cfg.projectId) {
    return null;
  }
  // Initialize with projectId ONLY — verifyIdToken() requires zero GCP IAM permissions
  const app = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
  return { auth: getAuth(app), cfg };
}

export interface AuthenticatedAdminCaller {
  uid: string;
  email: string;
  role: string;
}

export type AdminAuthVerificationFailure = {
  ok: false;
  status: number;
  error: string;
};

export type AdminAuthVerificationResult =
  | {
      ok: true;
      caller: AuthenticatedAdminCaller;
    }
  | AdminAuthVerificationFailure;

declare global {
  namespace Express {
    interface Request {
      adminCaller?: AuthenticatedAdminCaller;
    }
  }
}

async function fetchUserRoleViaCallerToken(
  projectId: string,
  databaseId: string,
  uid: string,
  idToken: string
): Promise<string | null> {
  const dbName = databaseId && databaseId !== '(default)' ? databaseId : '(default)';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbName)}/documents/users/${encodeURIComponent(uid)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    const docJson = (await resp.json()) as {
      fields?: {
        role?: { stringValue?: string };
      };
    };
    return docJson?.fields?.role?.stringValue || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface AuthenticatedFirebaseUser {
  uid: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}

export type UserAuthVerificationResult =
  | {
      ok: true;
      user: AuthenticatedFirebaseUser;
    }
  | AdminAuthVerificationFailure;

export async function verifyFirebasePublicUser(
  req: Request
): Promise<UserAuthVerificationResult> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in with your EduSphere Google account.',
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing bearer authentication token.' };
  }

  const adminHandle = getFirebaseAdminAuth();
  if (!adminHandle) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase authentication verification is not configured on the server.',
    };
  }

  try {
    // checkRevoked stays false so zero GCP IAM permissions are required on Spark/Starter projects
    const decoded = await adminHandle.auth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = decoded.email_verified === true;

    if (!emailVerified) {
      return {
        ok: false,
        status: 403,
        error: 'A verified Google email address is required to link digital identity credentials.',
      };
    }

    return {
      ok: true,
      user: {
        uid: decoded.uid,
        email,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
        emailVerified,
      },
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired authentication token. Please sign in again.',
    };
  }
}

export async function verifyFirebaseAdminCaller(
  req: Request,
  allowedRoles: Set<string> = ALL_CENTRAL_ADMIN_ROLES
): Promise<AdminAuthVerificationResult> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in through the Central Admin Gate.',
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing bearer authentication token.' };
  }

  const adminHandle = getFirebaseAdminAuth();
  if (!adminHandle) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase authentication verification is not configured.',
    };
  }

  try {
    // checkRevoked stays false so zero GCP IAM role is required on Starter Tier projects
    const decoded = await adminHandle.auth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = decoded.email_verified === true;

    if (!emailVerified) {
      return {
        ok: false,
        status: 403,
        error: 'Verified Google email address is required for central administrative access.',
      };
    }

    if (email === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      if (!allowedRoles.has('super_admin')) {
        return {
          ok: false,
          status: 403,
          error: 'Forbidden: Account role is not permitted for this endpoint.',
        };
      }
      return {
        ok: true,
        caller: { uid: decoded.uid, email, role: 'super_admin' },
      };
    }

    const dbId = adminHandle.cfg.firestoreDatabaseId || '(default)';
    const role = await fetchUserRoleViaCallerToken(
      adminHandle.cfg.projectId!,
      dbId,
      decoded.uid,
      token
    );

    if (!role || !allowedRoles.has(role)) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: Only authorized central administrators can access this console.',
      };
    }

    return {
      ok: true,
      caller: { uid: decoded.uid, email, role },
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired authentication token. Please sign in again.',
    };
  }
}

export async function requireIntelligenceAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authResult = await verifyFirebaseAdminCaller(req, ALLOWED_INTELLIGENCE_ROLES);
  if (!authResult.ok) {
    res.status(authResult.status).json({
      ok: false,
      error: authResult.error,
    });
    return;
  }

  const rawAdminSession = req.headers['x-admin-session'];
  const adminSessionToken = Array.isArray(rawAdminSession)
    ? rawAdminSession[0]
    : rawAdminSession;
  const gateCheck = verifyAdminSessionToken(adminSessionToken, authResult.caller.uid);
  if (!gateCheck.ok) {
    res.status(401).json({
      ok: false,
      error: gateCheck.reason,
    });
    return;
  }

  req.adminCaller = authResult.caller;
  next();
}

export async function requireCentralAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authResult = await verifyFirebaseAdminCaller(req, ALL_CENTRAL_ADMIN_ROLES);
  if (!authResult.ok) {
    res.status(authResult.status).json({
      ok: false,
      error: authResult.error,
    });
    return;
  }

  const rawAdminSession = req.headers['x-admin-session'];
  const adminSessionToken = Array.isArray(rawAdminSession)
    ? rawAdminSession[0]
    : rawAdminSession;
  const gateCheck = verifyAdminSessionToken(adminSessionToken, authResult.caller.uid);
  if (!gateCheck.ok) {
    res.status(401).json({
      ok: false,
      error: gateCheck.reason,
    });
    return;
  }

  req.adminCaller = authResult.caller;
  next();
}
