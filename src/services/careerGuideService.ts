import { Institution } from '../types';
import { NIGERIAN_STATES } from '../data/nigerianStates';

export interface StudentCareerProfile {
  studentName?: string;
  interests: string[];
  customInterestNotes: string;
  strongSubjects: string[];
  utmeScoreEstimate: number | null;
  preferredSector:
    | 'any'
    | 'federal_university'
    | 'state_university'
    | 'private_university'
    | 'polytechnic';
  preferredRegionOrState: string;
  budgetPreference:
    | 'any'
    | 'subsidized_federal'
    | 'moderate_state'
    | 'private_flexible';
  careerGoals: string;
}

export interface CourseClusterRecommendation {
  clusterTitle: string;
  matchStrength: 'Strong Match' | 'High Potential' | 'Complementary Fit' | string;
  whyItFits: string;
  recommendedCourses: string[];
  jambSubjectCombination: string[];
  oLevelCoreSubjects: string[];
  typicalUtmeCutOffRange: string;
  careerPathways: string[];
}

export interface ProspectiveUniversityRecommendation {
  institutionId: string;
  institutionName: string;
  acronym: string;
  sectorLabel: string;
  state: string;
  recommendedProgramme: string;
  estimatedCutOff: string;
  admissionFit: 'Strong Match' | 'Target Reach' | 'Safe Choice' | string;
  reasonForRecommendation: string;
}

export interface CareerGuideRecommendation {
  careerSummary: string;
  recommendedCourseClusters: CourseClusterRecommendation[];
  prospectiveUniversities: ProspectiveUniversityRecommendation[];
  actionPlanSteps: string[];
  followUpQuestionPrompt: string;
}

export interface FollowUpExchange {
  id: string;
  question: string;
  answer: string;
  suggestedFollowUps: string[];
}

interface CandidateInstitutionSummary {
  id: string;
  name: string;
  acronym: string;
  level: string;
  ownership: string;
  state: string;
  city: string;
  accreditationBody: string;
  schoolFeesRange?: string;
  cutOff?: number;
  programs?: string[];
}

const TERTIARY_LEVELS = new Set([
  'federal_university',
  'state_university',
  'private_university',
  'polytechnic',
  'monotechnic',
  'college_of_education',
  'specialised_institution',
]);

function selectCandidateInstitutions(
  publicInstitutions: Institution[],
  profile: StudentCareerProfile
): CandidateInstitutionSummary[] {
  const tertiary = publicInstitutions.filter(
    (inst) => !inst.isHistorical && TERTIARY_LEVELS.has(inst.level)
  );

  const stateZoneMap = new Map<string, string>(
    NIGERIAN_STATES.map((s) => [s.name.toLowerCase(), s.zone.toLowerCase()])
  );

  const prefRegionLower = profile.preferredRegionOrState.toLowerCase();

  const scored = tertiary.map((inst) => {
    let score = 0;

    if (inst.verificationStatus === 'verified') score += 10;
    if (inst.faculties && inst.faculties.length > 0) score += 25;
    if (inst.admissionInfo?.generalCutOffMark) score += 15;
    if (inst.nationalRanking) score += Math.max(0, 20 - inst.nationalRanking);

    // Sector preference alignment
    if (profile.preferredSector !== 'any') {
      if (profile.preferredSector === 'polytechnic') {
        if (inst.level === 'polytechnic' || inst.level === 'monotechnic') score += 30;
      } else if (inst.level === profile.preferredSector) {
        score += 30;
      }
    } else if (
      inst.level === 'federal_university' ||
      inst.level === 'state_university' ||
      inst.level === 'private_university'
    ) {
      score += 12;
    }

    // Region / State preference alignment
    if (prefRegionLower !== 'any' && prefRegionLower !== 'any state in nigeria') {
      const instStateLower = (inst.state || '').toLowerCase();
      const instZoneLower = stateZoneMap.get(instStateLower) || '';
      if (instStateLower === prefRegionLower || instZoneLower === prefRegionLower) {
        score += 35;
      }
    }

    // Budget preference alignment
    if (profile.budgetPreference === 'subsidized_federal' && inst.ownership === 'Federal') {
      score += 15;
    } else if (profile.budgetPreference === 'moderate_state' && inst.ownership === 'State') {
      score += 15;
    } else if (profile.budgetPreference === 'private_flexible' && inst.ownership === 'Private') {
      score += 12;
    }

    return { inst, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 50).map(({ inst }) => {
    const programs = inst.faculties
      ? inst.faculties
          .flatMap((f) => f.departments.flatMap((d) => d.courses.map((c) => c.name)))
          .slice(0, 10)
      : undefined;

    return {
      id: inst.id,
      name: inst.name,
      acronym: inst.acronym,
      level: inst.level,
      ownership: inst.ownership,
      state: inst.state,
      city: inst.city,
      accreditationBody: inst.accreditationBody,
      schoolFeesRange: inst.schoolFeesRange,
      cutOff: inst.admissionInfo?.generalCutOffMark,
      programs,
    };
  });
}

export async function generateCareerGuidance(
  profile: StudentCareerProfile,
  publicInstitutions: Institution[]
): Promise<{ recommendation: CareerGuideRecommendation; model: string }> {
  const candidateInstitutions = selectCandidateInstitutions(publicInstitutions, profile);

  const res = await fetch('/api/career-guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile, candidateInstitutions }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data as { recommendation: CareerGuideRecommendation; model: string };
}

export async function askCareerFollowUp(
  profile: StudentCareerProfile,
  currentPlan: CareerGuideRecommendation,
  question: string,
  history: Array<{ role: 'student' | 'advisor'; text: string }>
): Promise<{ answer: string; suggestedFollowUps: string[] }> {
  const res = await fetch('/api/career-guide/refine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile, currentPlan, question, history }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data as { answer: string; suggestedFollowUps: string[] };
}
