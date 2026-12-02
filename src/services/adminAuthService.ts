import { auth } from '../lib/firebase';
import type { AdminSession, UserRole } from '../types';

export interface AdminGateStatusResponse {
  ok: boolean;
  mode: 'env_configured' | 'claimed' | 'needs_setup';
  uid: string;
  email: string;
  role: UserRole;
  error?: string;
}

export interface AdminGateUnlockResponse {
  ok: boolean;
  adminToken: string;
  expiresAt: number;
  uid: string;
  email: string;
  role: UserRole;
  error?: string;
  needsSetup?: boolean;
}

async function getFirebaseIdTokenHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Administrator Google sign-in is required.');
  }
  const idToken = await user.getIdToken(true);
  return {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchAdminGateStatus(): Promise<AdminGateStatusResponse> {
  const headers = await getFirebaseIdTokenHeaders();
  const resp = await fetch('/api/admin-auth/status', { headers });
  const data = (await resp.json()) as AdminGateStatusResponse;
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to verify administrator privileges.');
  }
  return data;
}

export async function setupAdminGatePasscode(passcode: string): Promise<AdminSession> {
  const headers = await getFirebaseIdTokenHeaders();
  const resp = await fetch('/api/admin-auth/setup', {
    method: 'POST',
    headers,
    body: JSON.stringify({ passcode }),
  });
  const data = (await resp.json()) as AdminGateUnlockResponse;
  if (!resp.ok || !data.ok || !data.adminToken) {
    throw new Error(data.error || 'Unable to initialize admin security passcode.');
  }
  return {
    token: data.adminToken,
    uid: data.uid,
    email: data.email,
    role: data.role,
    expiresAt: data.expiresAt,
  };
}

export async function verifyAdminGatePasscode(passcode: string): Promise<AdminSession> {
  const headers = await getFirebaseIdTokenHeaders();
  const resp = await fetch('/api/admin-auth/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ passcode }),
  });
  const data = (await resp.json()) as AdminGateUnlockResponse;
  if (!resp.ok || !data.ok || !data.adminToken) {
    const err = new Error(data.error || 'Admin security passcode verification failed.') as Error & {
      needsSetup?: boolean;
    };
    err.needsSetup = data.needsSetup;
    throw err;
  }
  return {
    token: data.adminToken,
    uid: data.uid,
    email: data.email,
    role: data.role,
    expiresAt: data.expiresAt,
  };
}
