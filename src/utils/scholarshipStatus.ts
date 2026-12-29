import type { Scholarship } from '../types';

export type ScholarshipLifecycleStatus = 'active' | 'upcoming' | 'expired' | 'archived';

export interface ScholarshipEvaluation {
  status: ScholarshipLifecycleStatus;
  label: string;
  isActiveOrUpcoming: boolean;
  isExpired: boolean;
  canShowVerifiedBadge: boolean;
  verificationLabel: string;
  deadlineDate: string;
  daysUntilDeadline: number | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoDateOnlyUtc(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    // End of deadline day UTC so a deadline dated "today" remains active through the day.
    return Date.UTC(year, month, day, 23, 59, 59, 999);
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseStartOfDayUtc(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    return Date.UTC(year, month, day, 0, 0, 0, 0);
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

export function evaluateScholarshipStatus(
  scholarship: Pick<Scholarship, 'deadline' | 'opensAt' | 'status' | 'isVerified' | 'lastVerifiedAt'>,
  now: Date = new Date()
): ScholarshipEvaluation {
  const nowMs = now.getTime();
  const deadlineMs = parseIsoDateOnlyUtc(scholarship.deadline);
  const opensMs = parseStartOfDayUtc(scholarship.opensAt);

  let status: ScholarshipLifecycleStatus;
  if (scholarship.status === 'archived') {
    status = 'archived';
  } else if (scholarship.status === 'expired') {
    status = 'expired';
  } else if (deadlineMs !== null && deadlineMs < nowMs) {
    status = 'expired';
  } else if (opensMs !== null && opensMs > nowMs) {
    status = 'upcoming';
  } else if (scholarship.status === 'upcoming') {
    status = 'upcoming';
  } else {
    status = 'active';
  }

  const isExpired = status === 'expired' || status === 'archived';
  const isActiveOrUpcoming = status === 'active' || status === 'upcoming';
  const daysUntilDeadline =
    deadlineMs !== null ? Math.ceil((deadlineMs - nowMs) / MS_PER_DAY) : null;

  const hasEvidence = Boolean(scholarship.isVerified && scholarship.lastVerifiedAt);
  const canShowVerifiedBadge = hasEvidence && isActiveOrUpcoming;

  let label: string;
  switch (status) {
    case 'active':
      label = 'Active';
      break;
    case 'upcoming':
      label = 'Upcoming';
      break;
    case 'expired':
      label = 'Expired · Historical Reference';
      break;
    case 'archived':
      label = 'Archived';
      break;
  }

  let verificationLabel: string;
  if (status === 'expired' || status === 'archived') {
    verificationLabel = scholarship.lastVerifiedAt
      ? `Closed / Historical (last checked ${scholarship.lastVerifiedAt})`
      : 'Closed / Historical — Cycle Not Active';
  } else if (canShowVerifiedBadge) {
    verificationLabel = `Verified Source (${scholarship.lastVerifiedAt})`;
  } else if (scholarship.isVerified && !scholarship.lastVerifiedAt) {
    verificationLabel = 'Source Listed — Current Cycle Verification Date Missing';
  } else {
    verificationLabel = 'Unverified — Confirm Cycle on Official Portal';
  }

  return {
    status,
    label,
    isActiveOrUpcoming,
    isExpired,
    canShowVerifiedBadge,
    verificationLabel,
    deadlineDate: scholarship.deadline || 'Not published',
    daysUntilDeadline,
  };
}
