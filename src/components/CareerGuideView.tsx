import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Compass,
  GraduationCap,
  Building2,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Bookmark,
  Send,
  AlertCircle,
  Loader2,
  Briefcase,
  MapPin,
  SlidersHorizontal,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NIGERIAN_STATES } from '../data/nigerianStates';
import { getRegulatoryAccreditationStatus } from '../services/institutionService';
import {
  askCareerFollowUp,
  CareerGuideRecommendation,
  FollowUpExchange,
  generateCareerGuidance,
  StudentCareerProfile,
} from '../services/careerGuideService';
import { Institution } from '../types';

interface InterestOption {
  id: string;
  label: string;
  examples: string;
}

const INTEREST_OPTIONS: InterestOption[] = [
  {
    id: 'Software, AI & Data Systems',
    label: 'Software, AI & Data Systems',
    examples: 'Coding, cybersecurity, data analytics, fintech & digital products',
  },
  {
    id: 'Medicine, Nursing & Allied Health',
    label: 'Medicine, Nursing & Allied Health',
    examples: 'Clinical care, pharmacy, medical lab science & public health',
  },
  {
    id: 'Engineering & Built Environment',
    label: 'Engineering & Built Environment',
    examples: 'Civil, electrical, mechanical, renewable energy & architecture',
  },
  {
    id: 'Business, Finance & Entrepreneurship',
    label: 'Business, Finance & Entrepreneurship',
    examples: 'Accounting, banking, economics, management & supply chain',
  },
  {
    id: 'Law, Governance & Public Policy',
    label: 'Law, Governance & Public Policy',
    examples: 'Legal practice, diplomacy, public administration & corporate law',
  },
  {
    id: 'Creative Media, Design & Humanities',
    label: 'Creative Media, Design & Humanities',
    examples: 'Mass communication, journalism, UI/UX, film & linguistics',
  },
  {
    id: 'Agriculture & Environmental Science',
    label: 'Agriculture & Environmental Science',
    examples: 'Agribusiness, food technology, geology & climate resilience',
  },
  {
    id: 'Education & Academic Research',
    label: 'Education & Academic Research',
    examples: 'STEM teaching, educational technology, psychology & lecturing',
  },
];

const NIGERIAN_SUBJECTS = [
  'English Language',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature in English',
  'Financial Accounting',
  'Commerce',
  'Geography',
  'Agricultural Science',
  'Civic Education',
  'Further Mathematics',
  'Technical Drawing',
  'Data Processing / ICT',
];

const SECTOR_OPTIONS: Array<{
  value: StudentCareerProfile['preferredSector'];
  label: string;
  desc: string;
}> = [
  {
    value: 'any',
    label: 'Any Accredited Tertiary',
    desc: 'Best balance across Federal, State, Private & Polytechnics',
  },
  {
    value: 'federal_university',
    label: 'Federal Universities',
    desc: 'Tuition-subsidized research institutions nationwide',
  },
  {
    value: 'state_university',
    label: 'State Universities',
    desc: 'Regional universities with accessible state indigene/non-indigene quotas',
  },
  {
    value: 'private_university',
    label: 'Private Universities',
    desc: 'Uninterrupted academic calendars & specialized facilities',
  },
  {
    value: 'polytechnic',
    label: 'Polytechnics & Technical',
    desc: 'Practical ND / HND engineering, computing & business diplomas',
  },
];

const BUDGET_OPTIONS: Array<{
  value: StudentCareerProfile['budgetPreference'];
  label: string;
  desc: string;
}> = [
  {
    value: 'any',
    label: 'No Strict Preference',
    desc: 'Show the strongest academic fit regardless of fee tier',
  },
  {
    value: 'subsidized_federal',
    label: 'Low / Subsidized Municipal Fees',
    desc: 'Prioritize Federal Universities and Federal Polytechnics',
  },
  {
    value: 'moderate_state',
    label: 'Moderate State Tuition',
    desc: 'Include State Universities and affordable public institutions',
  },
  {
    value: 'private_flexible',
    label: 'Flexible / Private & Scholarships',
    desc: 'Include Private Universities alongside scholarship-friendly options',
  },
];

const GEOPOLITICAL_ZONES = [
  'South West',
  'South South',
  'South East',
  'North Central',
  'North West',
  'North East',
];

const DEFAULT_PROFILE: StudentCareerProfile = {
  interests: [],
  customInterestNotes: '',
  strongSubjects: ['English Language', 'Mathematics'],
  utmeScoreEstimate: 220,
  preferredSector: 'any',
  preferredRegionOrState: 'Any State in Nigeria',
  budgetPreference: 'any',
  careerGoals: '',
};

export const CareerGuideView: React.FC = () => {
  const {
    publicInstitutions,
    openInstitutionProfile,
    toggleWatchlist,
    isInWatchlist,
    isAuthenticated,
    setCurrentTab,
    setFilterState,
    setSearchQuery,
  } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [profile, setProfile] = useState<StudentCareerProfile>(DEFAULT_PROFILE);
  const [hasUtmeEstimate, setHasUtmeEstimate] = useState(true);
  const [utmeInputText, setUtmeInputText] = useState<string>(String(DEFAULT_PROFILE.utmeScoreEstimate ?? 220));

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<CareerGuideRecommendation | null>(null);
  const [showQuestionnaire, setShowQuestionnaire] = useState(true);

  // Follow-up conversation state
  const [followUpInput, setFollowUpInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [followUps, setFollowUps] = useState<FollowUpExchange[]>([]);

  const institutionIndex = useMemo(() => {
    const byId = new Map<string, Institution>();
    const byName = new Map<string, Institution>();
    const byAcronym = new Map<string, Institution>();
    for (const inst of publicInstitutions) {
      byId.set(inst.id, inst);
      byName.set(inst.name.toLowerCase(), inst);
      if (inst.acronym) {
        byAcronym.set(inst.acronym.toLowerCase(), inst);
      }
    }
    return { byId, byName, byAcronym };
  }, [publicInstitutions]);

  const findMatchedInstitution = (
    institutionId: string,
    institutionName: string,
    acronym: string
  ): Institution | undefined => {
    if (institutionId && institutionIndex.byId.has(institutionId)) {
      return institutionIndex.byId.get(institutionId);
    }
    const nameMatch = institutionIndex.byName.get((institutionName || '').toLowerCase());
    if (nameMatch) return nameMatch;
    if (acronym) {
      return institutionIndex.byAcronym.get(acronym.toLowerCase());
    }
    return undefined;
  };

  const toggleInterest = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      interests: prev.interests.includes(id)
        ? prev.interests.filter((item) => item !== id)
        : [...prev.interests, id],
    }));
  };

  const toggleSubject = (subject: string) => {
    setProfile((prev) => ({
      ...prev,
      strongSubjects: prev.strongSubjects.includes(subject)
        ? prev.strongSubjects.filter((s) => s !== subject)
        : [...prev.strongSubjects, subject],
    }));
  };

  const applySampleProfile = (preset: 'stem' | 'health' | 'business') => {
    setErrorMessage(null);
    if (preset === 'stem') {
      setProfile({
        interests: ['Software, AI & Data Systems', 'Engineering & Built Environment'],
        customInterestNotes: 'Building fintech web platforms, solar microgrids, and automated systems.',
        strongSubjects: ['English Language', 'Mathematics', 'Physics', 'Chemistry', 'Further Mathematics', 'Data Processing / ICT'],
        utmeScoreEstimate: 255,
        preferredSector: 'any',
        preferredRegionOrState: 'South West',
        budgetPreference: 'any',
        careerGoals: 'I want a strong engineering or computer science degree with active tech innovation hubs.',
      });
      setUtmeInputText('255');
      setHasUtmeEstimate(true);
    } else if (preset === 'health') {
      setProfile({
        interests: ['Medicine, Nursing & Allied Health'],
        customInterestNotes: 'Clinical healthcare, biomedical diagnostics, and community medicine.',
        strongSubjects: ['English Language', 'Biology', 'Chemistry', 'Physics', 'Mathematics'],
        utmeScoreEstimate: 270,
        preferredSector: 'federal_university',
        preferredRegionOrState: 'Any State in Nigeria',
        budgetPreference: 'subsidized_federal',
        careerGoals: 'Qualify for MBBS, Pharmacy, or Medical Laboratory Science at an accredited teaching hospital.',
      });
      setUtmeInputText('270');
      setHasUtmeEstimate(true);
    } else {
      setProfile({
        interests: ['Business, Finance & Entrepreneurship', 'Law, Governance & Public Policy'],
        customInterestNotes: 'Corporate strategy, banking, commercial law, and macroeconomic policy.',
        strongSubjects: ['English Language', 'Mathematics', 'Economics', 'Government', 'Financial Accounting'],
        utmeScoreEstimate: 230,
        preferredSector: 'any',
        preferredRegionOrState: 'FCT Abuja',
        budgetPreference: 'moderate_state',
        careerGoals: 'Build a career in corporate finance, policy consulting, or commercial law.',
      });
      setUtmeInputText('230');
      setHasUtmeEstimate(true);
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    if (profile.interests.length === 0 && !profile.customInterestNotes.trim()) {
      setErrorMessage('Please select at least one area of interest or describe your goals in Step 1.');
      setStep(1);
      return;
    }

    if (profile.strongSubjects.length < 3) {
      setErrorMessage('Please select at least 3 strong WAEC/NECO/UTME subjects in Step 2 so we can match accurate JAMB combinations.');
      setStep(2);
      return;
    }

    setIsGenerating(true);
    try {
      const payload: StudentCareerProfile = {
        ...profile,
        utmeScoreEstimate: hasUtmeEstimate ? profile.utmeScoreEstimate : null,
      };
      const result = await generateCareerGuidance(payload, publicInstitutions);
      setRecommendation(result.recommendation);
      setFollowUps([]);
      setRefineError(null);
      setShowQuestionnaire(false);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate career guide right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFollowUpSubmit = async (questionText?: string) => {
    const q = (questionText ?? followUpInput).trim();
    if (!q || !recommendation || isRefining) return;

    setRefineError(null);
    setIsRefining(true);
    try {
      const history = followUps.flatMap((ex) => [
        { role: 'student' as const, text: ex.question },
        { role: 'advisor' as const, text: ex.answer },
      ]);
      const payload: StudentCareerProfile = {
        ...profile,
        utmeScoreEstimate: hasUtmeEstimate ? profile.utmeScoreEstimate : null,
      };
      const result = await askCareerFollowUp(payload, recommendation, q, history);
      setFollowUps((prev) => [
        ...prev,
        {
          id: `fu-${Date.now()}`,
          question: q,
          answer: result.answer,
          suggestedFollowUps: result.suggestedFollowUps || [],
        },
      ]);
      if (!questionText) {
        setFollowUpInput('');
      }
    } catch (err: unknown) {
      setRefineError(err instanceof Error ? err.message : 'Could not answer follow-up question.');
    } finally {
      setIsRefining(false);
    }
  };

  const getUtmeTierHint = (score: number | null) => {
    if (!hasUtmeEstimate || score === null) {
      return 'Score undecided — recommendations will include official JAMB minimums (150 Universities & Nursing, 100 Polytechnics & COEs).';
    }
    if (score >= 260) {
      return 'Competitive Tier (260+) — Eligible for flagship Federal & Private Medicine, Law, and Engineering quotas.';
    }
    if (score >= 200) {
      return 'University Merit Tier (200–259) — Strong fit for most Federal, State & Private University degree programmes.';
    }
    if (score >= 150) {
      return 'University & Nursing Minimum Tier (150–199) — Meets the official 150 JAMB minimum for Universities and Colleges of Nursing Sciences.';
    }
    if (score >= 100) {
      return 'Polytechnic & COE Minimum Tier (100–149) — Meets the official 100 JAMB minimum for Polytechnics (ND), Monotechnics, and Colleges of Education.';
    }
    return 'Foundation & Pathway Tier (1–99) — Below official 100 JAMB threshold; explore Pre-ND, IJMB, JUPEB, or UTME preparation.';
  };

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* 1. HERO HEADER */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Career & Admissions Counselor</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>NUC · NBTE · JAMB CAPS Grounded</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
            AI Career & University Pathway Guide
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Tell us what sparks your curiosity, your strongest WAEC/NECO subjects, and your preferred study environment. We match your profile to accredited Nigerian course clusters, exact JAMB subject combinations, and prospective universities in our verified registry.
          </p>
        </section>

        {/* 2. QUESTIONNAIRE WIZARD */}
        {showQuestionnaire && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 shadow-sm space-y-6">
            {/* Step Progress & Sample Presets */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="grid grid-cols-3 gap-2 sm:gap-3 flex-1 max-w-2xl">
                {[
                  { num: 1 as const, label: 'Interests & Goals' },
                  { num: 2 as const, label: 'Subjects & UTME' },
                  { num: 3 as const, label: 'School & Location' },
                ].map((s) => {
                  const isActive = step === s.num;
                  const isDone = step > s.num;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() => setStep(s.num)}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : isDone
                          ? 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100/70'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-[11px] font-mono uppercase tracking-wider opacity-80">
                        Step 0{s.num}
                      </div>
                      <div className="text-xs font-bold truncate mt-0.5">{s.label}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Quick-fill sample:</span>
                <button
                  type="button"
                  onClick={() => applySampleProfile('stem')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-slate-700 font-medium transition-colors"
                >
                  Tech & Engineering
                </button>
                <button
                  type="button"
                  onClick={() => applySampleProfile('health')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-slate-700 font-medium transition-colors"
                >
                  Medicine & Health
                </button>
                <button
                  type="button"
                  onClick={() => applySampleProfile('business')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-slate-700 font-medium transition-colors"
                >
                  Finance & Law
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Career Guide Notice</div>
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>
              </div>
            )}

            {/* STEP 1: INTERESTS & GOALS */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    1. Which career fields or subjects excite you most?
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Select one or more broad interest areas, and optionally add specific hobbies or career ambitions below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {INTEREST_OPTIONS.map((opt) => {
                    const selected = profile.interests.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleInterest(opt.id)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                          selected
                            ? 'bg-teal-50/90 border-teal-600 ring-2 ring-teal-600/15'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 leading-snug">
                            {opt.label}
                          </span>
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              selected ? 'text-teal-700' : 'text-slate-300'
                            }`}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {opt.examples}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="custom-interest-notes"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Specific topics or activities you enjoy (Optional)
                    </label>
                    <textarea
                      id="custom-interest-notes"
                      rows={3}
                      value={profile.customInterestNotes}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, customInterestNotes: e.target.value }))
                      }
                      placeholder="e.g. I enjoy solving math puzzles, fixing electronics, writing essays, or helping patients..."
                      className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="career-goals"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Long-term career vision or work style (Optional)
                    </label>
                    <textarea
                      id="career-goals"
                      rows={3}
                      value={profile.careerGoals}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, careerGoals: e.target.value }))
                      }
                      placeholder="e.g. Work in renewable energy, start an agribusiness, or qualify for medical residency..."
                      className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: ACADEMIC STRENGTHS & UTME */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    2. What are your strongest secondary school subjects & UTME target?
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Choose at least 3 WAEC/NECO/NABTEB subjects where you perform well so we verify accurate JAMB subject combinations.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {NIGERIAN_SUBJECTS.map((subject) => {
                    const selected = profile.strongSubjects.includes(subject);
                    return (
                      <button
                        key={subject}
                        type="button"
                        onClick={() => toggleSubject(subject)}
                        className={`px-3 py-2.5 rounded-lg border text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{subject}</span>
                        {selected && <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        JAMB UTME Score (Actual or Target Estimate)
                      </h3>
                      <p className="text-xs text-slate-600">
                        Used to balance Target Reach, Strong Match, and Safe Choice institutions.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!hasUtmeEstimate}
                        onChange={(e) => setHasUtmeEstimate(!e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Undecided / Not yet taken</span>
                    </label>
                  </div>

                  {hasUtmeEstimate && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <label htmlFor="utme-score-manual" className="text-slate-600 font-medium">
                          Enter or Adjust Exact UTME Score (1 – 400):
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="utme-score-manual"
                            type="number"
                            min={1}
                            max={400}
                            step={1}
                            value={utmeInputText}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setUtmeInputText(raw);
                              if (raw === '') return;
                              const parsed = Math.max(1, Math.min(400, Math.round(Number(raw))));
                              if (!Number.isNaN(parsed)) {
                                setProfile((prev) => ({
                                  ...prev,
                                  utmeScoreEstimate: parsed,
                                }));
                              }
                            }}
                            onBlur={() => {
                              const n = Math.max(
                                1,
                                Math.min(400, Math.round(Number(utmeInputText) || profile.utmeScoreEstimate || 150))
                              );
                              setUtmeInputText(String(n));
                              setProfile((prev) => ({ ...prev, utmeScoreEstimate: n }));
                            }}
                            className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-right font-mono text-base font-bold text-teal-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                            aria-label="Manual JAMB UTME score input"
                          />
                          <span className="font-mono text-xs text-slate-500">/ 400</span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={400}
                        step={1}
                        value={profile.utmeScoreEstimate ?? 220}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setUtmeInputText(String(val));
                          setProfile((prev) => ({
                            ...prev,
                            utmeScoreEstimate: val,
                          }));
                        }}
                        className="w-full accent-teal-700"
                        aria-label="Estimated JAMB UTME score slider"
                      />
                      <div className="flex justify-between text-[10px] font-mono text-slate-400 px-0.5">
                        <span>1</span>
                        <span>100 (Poly/COE)</span>
                        <span>150 (Uni/Nursing)</span>
                        <span>200</span>
                        <span>300</span>
                        <span>400</span>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-teal-900 bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
                    {getUtmeTierHint(profile.utmeScoreEstimate)}
                  </p>
                </div>
              </div>
            )}

            {/* STEP 3: UNIVERSITY & LOCATION PREFERENCES */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    3. Preferred Nigerian Institution Type, Location & Budget
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Refine your prospective university shortlist by sector, state or geopolitical zone, and tuition affordability.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">Preferred Tertiary Sector</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {SECTOR_OPTIONS.map((opt) => {
                      const active = profile.preferredSector === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setProfile((prev) => ({ ...prev, preferredSector: opt.value }))
                          }
                          className={`text-left p-3.5 rounded-xl border transition-all space-y-1 ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <p
                            className={`text-[11px] leading-snug ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <label
                      htmlFor="preferred-region"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Preferred State or Geopolitical Zone
                    </label>
                    <select
                      id="preferred-region"
                      value={profile.preferredRegionOrState}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          preferredRegionOrState: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="Any State in Nigeria">Any State in Nigeria (Nationwide)</option>
                      <optgroup label="Geopolitical Zones">
                        {GEOPOLITICAL_ZONES.map((zone) => (
                          <option key={zone} value={zone}>
                            {zone} Region
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Specific Nigerian State / FCT">
                        {NIGERIAN_STATES.map((s) => (
                          <option key={s.code} value={s.name}>
                            {s.name} ({s.zone})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="budget-preference"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Tuition & Funding Priority
                    </label>
                    <select
                      id="budget-preference"
                      value={profile.budgetPreference}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          budgetPreference: e.target.value as StudentCareerProfile['budgetPreference'],
                        }))
                      }
                      className="w-full px-3 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {BUDGET_OPTIONS.map((b) => (
                        <option key={b.value} value={b.value}>
                          {b.label} — {b.desc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Wizard Navigation Footer */}
            <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                )}
                {recommendation && (
                  <button
                    type="button"
                    onClick={() => setShowQuestionnaire(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {step < 3 ? (
                  <button
                    type="button"
                    onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <span>Next Step</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleGenerate()}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg shadow-sm transition-colors"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Career & University Matches...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Generate AI Career Roadmap</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 3. GENERATED RESULTS VIEWPORT */}
        {recommendation && (
          <div className="view-stack">
            {/* Profile Summary & Actions */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                    Personalized Academic Assessment
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Your Nigerian Course Clusters & Prospective Institutions
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                    <span>
                      <strong>Interests:</strong>{' '}
                      {profile.interests.length > 0
                        ? profile.interests.join(', ')
                        : 'Custom Goals'}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span>
                      <strong>UTME Target:</strong>{' '}
                      {hasUtmeEstimate && profile.utmeScoreEstimate
                        ? `${profile.utmeScoreEstimate}/400`
                        : 'Undecided'}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span>
                      <strong>Location:</strong> {profile.preferredRegionOrState}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuestionnaire(true);
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Adjust Answers</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfile(DEFAULT_PROFILE);
                      setRecommendation(null);
                      setFollowUps([]);
                      setShowQuestionnaire(true);
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Start Over</span>
                  </button>
                </div>
              </div>

              <div className="bg-slate-900 text-slate-100 rounded-xl p-5 flex items-start gap-3.5">
                <Compass className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                    Advisor Synthesis
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed text-slate-200">
                    {recommendation.careerSummary}
                  </p>
                </div>
              </div>
            </div>

            {/* Recommended Course Clusters */}
            <section className="space-y-4">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  Recommended Course Clusters & JAMB Combinations
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Tailored Nigerian degree and diploma clusters matched to your WAEC/NECO strengths and career aspirations.
                </p>
              </div>

              <div className="responsive-grid-2">
                {recommendation.recommendedCourseClusters.map((cluster, idx) => (
                  <article
                    key={`${cluster.clusterTitle}-${idx}`}
                    className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-teal-700 uppercase tracking-wider">
                          {cluster.matchStrength}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          Typical UTME: {cluster.typicalUtmeCutOffRange}
                        </span>
                      </div>

                      <h4 className="text-base sm:text-lg font-bold text-slate-900">
                        {cluster.clusterTitle}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {cluster.whyItFits}
                      </p>

                      <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900 block mb-1">
                            Recommended Nigerian Programmes
                          </span>
                          <p className="text-slate-700 leading-relaxed">
                            {cluster.recommendedCourses.join(' · ')}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900">
                              <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                              <span>JAMB UTME (4 Subjects)</span>
                            </div>
                            <p className="text-slate-700 leading-relaxed">
                              {cluster.jambSubjectCombination.join(', ')}
                            </p>
                          </div>

                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900">
                              <GraduationCap className="w-3.5 h-3.5 text-teal-700" />
                              <span>O-Level Core Credits</span>
                            </div>
                            <p className="text-slate-700 leading-relaxed">
                              {cluster.oLevelCoreSubjects.join(', ')}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 text-xs flex items-start gap-2 text-slate-600">
                      <Briefcase className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900">Career Pathways:</strong>{' '}
                        {cluster.careerPathways.join(' · ')}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Prospective Nigerian Universities */}
            <section className="space-y-4">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  Prospective Nigerian Universities & Institutions
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Shortlisted institutions aligned with your UTME band, preferred location, and programme cluster. Open any matched school profile or save it to your Watchlist.
                </p>
              </div>

              <div className="responsive-grid-3">
                {recommendation.prospectiveUniversities.map((uni, idx) => {
                  const matchedInst = findMatchedInstitution(
                    uni.institutionId,
                    uni.institutionName,
                    uni.acronym
                  );
                  const regBadge = matchedInst
                    ? getRegulatoryAccreditationStatus(matchedInst)
                    : null;
                  const saved = matchedInst ? isInWatchlist(matchedInst.id) : false;

                  return (
                    <article
                      key={`${uni.institutionName}-${idx}`}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-teal-700 uppercase tracking-wider">
                            {uni.admissionFit}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            Cut-off: {uni.estimatedCutOff}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-base font-bold text-slate-900 leading-snug">
                            {matchedInst ? matchedInst.name : uni.institutionName}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                            {uni.acronym && (
                              <>
                                <span className="font-semibold text-slate-700">
                                  {matchedInst?.acronym || uni.acronym}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{uni.sectorLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-teal-700" />
                              {matchedInst?.state || uni.state}
                            </span>
                          </div>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                          <span className="text-slate-500 block">Target Programme</span>
                          <strong className="text-slate-900">{uni.recommendedProgramme}</strong>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed">
                          {uni.reasonForRecommendation}
                        </p>

                        {regBadge && (
                          <div className="text-[11px] font-medium flex items-center gap-1.5 text-slate-700">
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                regBadge.status === 'active'
                                  ? 'text-emerald-600'
                                  : regBadge.status === 'expired'
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                              }`}
                            />
                            <span>
                              {regBadge.regulator} Status: <strong>{regBadge.label}</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        {matchedInst ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openInstitutionProfile(matchedInst.id)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors"
                            >
                              <span>View School Profile</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            {isAuthenticated && (
                              <button
                                type="button"
                                onClick={() => toggleWatchlist(matchedInst.id)}
                                aria-label={
                                  saved
                                    ? `Remove ${matchedInst.name} from watchlist`
                                    : `Save ${matchedInst.name} to watchlist`
                                }
                                className={`p-2 rounded-lg border transition-colors ${
                                  saved
                                    ? 'bg-teal-50 border-teal-600 text-teal-700'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery(uni.institutionName);
                              setFilterState(uni.state || 'all');
                              setCurrentTab('schools');
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors"
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>Search in Directory</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 4-Step Action Plan & Follow-up Counselor */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Action Plan */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Your 4-Step Nigerian Admissions Action Plan
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Practical steps to keep your UTME, O-Level, and JAMB CAPS eligibility on track.
                  </p>
                </div>

                <ol className="space-y-3">
                  {recommendation.actionPlanSteps.map((stepText, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed"
                    >
                      <span className="w-6 h-6 rounded-md bg-teal-700 text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Interactive Follow-Up Refinement */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Ask Follow-Up Questions
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Compare two universities, explore scholarship options, or test alternative JAMB score scenarios.
                    </p>
                  </div>

                  {/* Quick prompt chips */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      recommendation.followUpQuestionPrompt,
                      'Compare fees and cut-offs for my top 2 recommended schools',
                      'What Nigerian scholarships fit these course clusters?',
                    ]
                      .filter(Boolean)
                      .slice(0, 3)
                      .map((promptText, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={isRefining}
                          onClick={() => handleFollowUpSubmit(promptText)}
                          className="text-left text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
                        >
                          {promptText}
                        </button>
                      ))}
                  </div>

                  {/* Follow-up conversation feed */}
                  {followUps.length > 0 && (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1 pt-2 border-t border-slate-100">
                      {followUps.map((ex) => (
                        <div key={ex.id} className="space-y-2 text-xs">
                          <div className="bg-slate-900 text-white rounded-lg px-3.5 py-2.5 font-medium">
                            {ex.question}
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-700 leading-relaxed whitespace-pre-line">
                            {ex.answer}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {refineError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {refineError}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleFollowUpSubmit();
                  }}
                  className="flex items-center gap-2 pt-2 border-t border-slate-100"
                >
                  <input
                    type="text"
                    value={followUpInput}
                    onChange={(e) => setFollowUpInput(e.target.value)}
                    placeholder="Ask about fees, Direct Entry, cut-offs, or alternative courses..."
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={isRefining || !followUpInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
                  >
                    {isRefining ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Ask</span>
                  </button>
                </form>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
