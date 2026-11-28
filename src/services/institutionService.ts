import {
  Institution,
  InstitutionCategory,
  InstitutionLevel,
} from '../types';

export interface CompletenessReport {
  score: number;
  total: number;
  isComplete: boolean;
  missingFields: string[];
}

export function getInstitutionCompleteness(inst: Institution): CompletenessReport {
  const checks: { label: string; ok: boolean }[] = [
    { label: 'Official Name & Acronym', ok: Boolean(inst.name?.trim() && inst.acronym?.trim()) },
    { label: 'State, LGA & Physical Address', ok: Boolean(inst.state?.trim() && inst.lga?.trim() && inst.address?.trim()) },
    { label: 'Contact Email & Phone', ok: Boolean(inst.email?.trim() && inst.phone?.trim()) },
    { label: 'Official Website', ok: Boolean(inst.websiteUrl?.trim() && inst.websiteUrl !== 'https://') },
    { label: 'Accreditation & Source Reference', ok: Boolean(inst.accreditationBody?.trim() && inst.sourceReference?.name?.trim()) },
    { label: 'Faculties or Courses Catalogued', ok: Boolean(inst.faculties && inst.faculties.length > 0) },
    { label: 'Admissions / Cut-off Info', ok: Boolean(inst.admissionInfo?.guidelines?.trim()) },
  ];

  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  const score = checks.length - missingFields.length;
  return {
    score,
    total: checks.length,
    isComplete: missingFields.length === 0,
    missingFields,
  };
}

export interface RegulatoryAccreditationBadge {
  status: 'active' | 'expired' | 'pending';
  label: string;
  regulator: string;
  summary: string;
}

export function getRegulatoryAccreditationStatus(inst: Institution): RegulatoryAccreditationBadge {
  const body = inst.accreditationBody || '';
  const regulator = body.includes('NUC')
    ? 'NUC'
    : body.includes('NCCE')
    ? 'NCCE'
    : body.includes('NBTE')
    ? 'NBTE'
    : body.includes('NABTEB')
    ? 'NABTEB'
    : body.includes('WAEC') || body.includes('NECO')
    ? 'FME / WAEC / NECO'
    : body.trim() || 'Statutory';

  const accStatusLower = (inst.accreditationStatus || '').toLowerCase();
  const noteLower = (inst.operationalStatusNote || '').toLowerCase();

  if (
    accStatusLower.includes('expired') ||
    noteLower.includes('expired') ||
    inst.verificationStatus === 'rejected'
  ) {
    return {
      status: 'expired',
      label: 'Expired',
      regulator,
      summary:
        inst.operationalStatusNote ||
        `Latest ${regulator} regulatory data indicates expired accreditation or programme approval.`,
    };
  }

  if (inst.isHistorical) {
    return {
      status: 'expired',
      label: 'Expired (Converted)',
      regulator,
      summary: inst.successorName
        ? `Historical institution converted to ${inst.successorName}; prior ${regulator} charter superseded.`
        : `Historical / converted ${regulator} record; prior institutional charter superseded.`,
    };
  }

  if (
    inst.verificationStatus === 'verified' ||
    /\b(active|full|accredited|listed in statutory directory)\b/i.test(inst.accreditationStatus || '')
  ) {
    return {
      status: 'active',
      label: 'Active',
      regulator,
      summary: `Active accreditation / statutory standing per latest ${regulator} regulatory data.`,
    };
  }

  return {
    status: 'pending',
    label: inst.verificationStatus === 'flagged' ? 'Flagged / Under Review' : 'Pending Verification',
    regulator,
    summary:
      inst.operationalStatusNote ||
      `Current ${regulator} regulatory accreditation status requires separate verification.`,
  };
}

export function inferCategoryFromLevel(level: InstitutionLevel): InstitutionCategory {
  switch (level) {
    case 'federal_university':
    case 'state_university':
    case 'private_university':
      return 'university';
    case 'polytechnic':
      return 'polytechnic';
    case 'monotechnic':
      return 'monotechnic';
    case 'college_of_education':
      return 'college_of_education';
    case 'vocational':
      return 'technical_vocational';
    case 'secondary':
      return 'secondary_school';
    case 'primary':
      return 'primary_school';
    case 'nursery':
      return 'nursery_school';
    default:
      return 'specialised_institution';
  }
}
