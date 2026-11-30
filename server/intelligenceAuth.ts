import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'oluwatg@gmail.com';
const ALLOWED_ADMIN_ROLES = new Set(['super_admin', 'editor']);

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfigFile(): FirebaseConfigFile {
  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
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

export async function requireIntelligenceAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Authentication required. Please sign in as a Super Admin or Editorial staff member.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Missing bearer authentication token.' });
    return;
  }

  const adminHandle = getFirebaseAdminAuth();
  if (!adminHandle) {
    res.status(503).json({ ok: false, error: 'Firebase authentication verification is not configured.' });
    return;
  }

  try {
    // checkRevoked stays false so zero GCP IAM role is required on Starter Tier projects
    const decoded = await adminHandle.auth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const emailVerified = decoded.email_verified === true;

    if (!emailVerified) {
      res.status(403).json({
        ok: false,
        error: 'Verified Google email address is required for Education Intelligence administration.',
      });
      return;
    }

    if (email === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      req.adminCaller = { uid: decoded.uid, email, role: 'super_admin' };
      next();
      return;
    }

    const dbId = adminHandle.cfg.firestoreDatabaseId || '(default)';
    const role = await fetchUserRoleViaCallerToken(
      adminHandle.cfg.projectId!,
      dbId,
      decoded.uid,
      token
    );

    if (!role || !ALLOWED_ADMIN_ROLES.has(role)) {
      res.status(403).json({
        ok: false,
        error: 'Forbidden: Only Super Administrators or Editorial Staff can manage Education Intelligence.',
      });
      return;
    }

    req.adminCaller = { uid: decoded.uid, email, role };
    next();
  } catch {
    res.status(401).json({
      ok: false,
      error: 'Invalid or expired authentication token. Please sign in again.',
    });
  }
}
