import type { Institution } from '../types';

export type FieldVerificationState = 'verified' | 'unverified' | 'placeholder';

// Exact synthetic placeholder patterns discovered during Phase D0/D1 audit:
// 1. Sequential seed numbers in src/data/registryBatches.ts: +234 803 123 [4-9]0xx
// 2. Founding-year seed numbers in src/data/initialData.ts: +234 803 400 (19xx|20xx)
const PLACEHOLDER_PHONE_PATTERNS: RegExp[] = [
  /^\+?234\s*803\s*123\s*[4-9]0\d{2}$/,
  /^\+?234\s*803\s*400\s*(?:19|20)\d{2}$/,
];

export function isPlaceholderPhoneNumber(phone?: string | null): boolean {
  if (!phone) return false;
  const normalized = phone.trim().replace(/[-()]/g, ' ').replace(/\s+/g, ' ');
  return PLACEHOLDER_PHONE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export interface InstitutionPhoneDisplay {
  value: string | null;
  state: FieldVerificationState;
  badgeText: string;
  helperText: string;
}

export function getInstitutionPhoneDisplay(
  institution: Pick<Institution, 'phone' | 'contactVerification'>
): InstitutionPhoneDisplay {
  const raw = (institution.phone || '').trim();
  const explicitState = institution.contactVerification?.phone;

  if (explicitState === 'placeholder' || isPlaceholderPhoneNumber(raw)) {
    return {
      value: null,
      state: 'placeholder',
      badgeText: 'Not Yet Verified',
      helperText:
        'Official telephone has not yet been verified. Placeholder directory digits are intentionally withheld.',
    };
  }

  if (!raw) {
    return {
      value: null,
      state: 'unverified',
      badgeText: 'Not Published',
      helperText: 'Official telephone has not yet been verified or published.',
    };
  }

  if (explicitState === 'verified') {
    return {
      value: raw,
      state: 'verified',
      badgeText: 'Verified Contact',
      helperText: 'Telephone number verified against an official institutional source.',
    };
  }

  return {
    value: raw,
    state: 'unverified',
    badgeText: 'Unverified Contact',
    helperText: 'Listed telephone has not been independently verified by EduSphere.',
  };
}

export function getInstitutionEmailDisplay(
  institution: Pick<Institution, 'email' | 'contactVerification'>
): {
  value: string | null;
  state: FieldVerificationState;
  badgeText: string;
} {
  const raw = (institution.email || '').trim();
  const explicitState = institution.contactVerification?.email;

  if (!raw) {
    return { value: null, state: 'unverified', badgeText: 'Not Published' };
  }
  if (explicitState === 'verified') {
    return { value: raw, state: 'verified', badgeText: 'Verified Contact' };
  }
  return { value: raw, state: 'unverified', badgeText: 'Unverified Contact' };
}

export function hasUnverifiedContactFields(
  institution: Pick<Institution, 'phone' | 'email' | 'contactVerification'>
): boolean {
  const phone = getInstitutionPhoneDisplay(institution);
  const email = getInstitutionEmailDisplay(institution);
  return phone.state !== 'verified' || email.state !== 'verified';
}
