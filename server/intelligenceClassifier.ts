import crypto from 'node:crypto';
import type {
  EducationIntelligenceCategory,
  IntelligenceEducationLevel,
  IntelligencePublicationStatus,
  IntelligenceRelevanceStatus,
  IntelligenceSource,
  RawFetchedArticle,
} from './intelligenceTypes.ts';

export interface ClassificationOutcome {
  relevance_status: IntelligenceRelevanceStatus;
  relevance_score: number;
  relevance_reason: string;
  publication_status: IntelligencePublicationStatus;
  category: EducationIntelligenceCategory;
  education_level: IntelligenceEducationLevel;
  country: string;
  institution_id: string | null;
  institution_name: string | null;
  is_featured: boolean;
}

interface InstitutionMatcher {
  id: string;
  name: string;
  patterns: RegExp[];
  level: IntelligenceEducationLevel;
}

const INSTITUTION_MATCHERS: InstitutionMatcher[] = [
  {
    id: 'inst-ui',
    name: 'University of Ibadan',
    patterns: [/\buniversity of ibadan\b/i, /\bui ibadan\b/i],
    level: 'University',
  },
  {
    id: 'inst-unilag',
    name: 'University of Lagos',
    patterns: [/\buniversity of lagos\b/i, /\bunilag\b/i],
    level: 'University',
  },
  {
    id: 'inst-oau',
    name: 'Obafemi Awolowo University',
    patterns: [/\bobafemi awolowo university\b/i, /\boau ile-ife\b/i, /\boau\b/i],
    level: 'University',
  },
  {
    id: 'inst-abu',
    name: 'Ahmadu Bello University',
    patterns: [/\bahmadu bello university\b/i, /\babu zaria\b/i],
    level: 'University',
  },
  {
    id: 'inst-unn',
    name: 'University of Nigeria, Nsukka',
    patterns: [/\buniversity of nigeria\b/i, /\bunn\b/i],
    level: 'University',
  },
  {
    id: 'inst-uniben',
    name: 'University of Benin',
    patterns: [/\buniversity of benin\b/i, /\buniben\b/i],
    level: 'University',
  },
  {
    id: 'inst-uniport',
    name: 'University of Port Harcourt',
    patterns: [/\buniversity of port harcourt\b/i, /\buniport\b/i],
    level: 'University',
  },
  {
    id: 'inst-unilorin',
    name: 'University of Ilorin',
    patterns: [/\buniversity of ilorin\b/i, /\bunilorin\b/i],
    level: 'University',
  },
  {
    id: 'inst-futa',
    name: 'Federal University of Technology, Akure',
    patterns: [/\bfederal university of technology,? akure\b/i, /\bfuta\b/i],
    level: 'University',
  },
  {
    id: 'inst-futminna',
    name: 'Federal University of Technology, Minna',
    patterns: [/\bfederal university of technology,? minna\b/i, /\bfutminna\b/i],
    level: 'University',
  },
  {
    id: 'inst-futo',
    name: 'Federal University of Technology, Owerri',
    patterns: [/\bfederal university of technology,? owerri\b/i, /\bfuto\b/i],
    level: 'University',
  },
  {
    id: 'inst-lasu',
    name: 'Lagos State University',
    patterns: [/\blagos state university\b/i, /\blasu\b/i],
    level: 'University',
  },
  {
    id: 'inst-cu',
    name: 'Covenant University',
    patterns: [/\bcovenant university\b/i],
    level: 'University',
  },
  {
    id: 'inst-babcock',
    name: 'Babcock University',
    patterns: [/\bbabcock university\b/i],
    level: 'University',
  },
  {
    id: 'inst-buk',
    name: 'Bayero University, Kano',
    patterns: [/\bbayero university\b/i, /\bbuk\b/i],
    level: 'University',
  },
  {
    id: 'inst-uniabuja',
    name: 'University of Abuja',
    patterns: [/\buniversity of abuja\b/i, /\buniabuja\b/i],
    level: 'University',
  },
  {
    id: 'inst-yabatech',
    name: 'Yaba College of Technology',
    patterns: [/\byaba college of technology\b/i, /\byabatech\b/i],
    level: 'Polytechnic',
  },
  {
    id: 'inst-fedpoly-nekede',
    name: 'Federal Polytechnic, Nekede',
    patterns: [/\bfederal polytechnic,? nekede\b/i],
    level: 'Polytechnic',
  },
  {
    id: 'inst-auchipoly',
    name: 'Auchi Polytechnic',
    patterns: [/\bauchi polytechnic\b/i],
    level: 'Polytechnic',
  },
  {
    id: 'inst-fce-zaria',
    name: 'Federal College of Education, Zaria',
    patterns: [/\bfederal college of education,? zaria\b/i],
    level: 'College of Education',
  },
];

// Strong academic & educational core signals (Nigerian + International)
const STRONG_EDU_TERMS: RegExp[] = [
  /\b(jamb|utme|de|direct entry|caps)\b/i,
  /\b(waec|neco|nabteb|wassce|ssce|bece|jsce)\b/i,
  /\b(nuc|nbte|ncce|tetfund|nel?fund|ubec|trcn|federal ministry of education)\b/i,
  /\b(university|universities|polytechnic|polytechnics|college of education|monotechnic)\b/i,
  /\b(vice[- ]chancellor|rector|provost|registrar|matriculation|convocation)\b/i,
  /\b(admission|admissions|cut[- ]off|post[- ]utme|screening|merit list)\b/i,
  /\b(scholarship|scholarships|bursary|fellowship|tuition|school fees)\b/i,
  /\b(accreditation|curriculum|syllabus|academic calendar|resumption|semester)\b/i,
  /\b(asuu|asup|coeasu|naat|ssanu|nasu|student union)\b/i,
  /\b(undergraduate|postgraduate|masters|phd|doctoral|b\.sc|hnd|nce|nd)\b/i,
  /\b(edtech|e-learning|online learning|mooc|stem education|literacy|teacher training)\b/i,
  /\b(primary school|secondary school|high school|unity college|boarding school|headteacher)\b/i,
  /\b(higher education|international education|study abroad|student recruitment|student visa)\b/i,
  /\b(special educational needs|school staff|school inspection|ofsted|schooling|back to school)\b/i,
  /\b(education reform|education minister|ministry of education|department for education|vocational|apprenticeship)\b/i,
];

// Moderate education indicators
const MODERATE_EDU_TERMS: RegExp[] = [
  /\b(students?|lecturers?|professors?|teachers?|pupils?|educators?|trainees?|schoolchildren)\b/i,
  /\b(campus|faculty|department|degree|diploma|certificate|research|grant|revision)\b/i,
  /\b(exam|examination|timetable|result|transcript|nysc|siwes)\b/i,
  /\b(learning|classroom|textbook|library|laboratory|schools?|academics?|educat(?:ion|ional|ing))\b/i,
];

// Strong exclusion topics when education is absent or incidental
const NON_EDUCATION_EXCLUSION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Celebrity & Entertainment',
    regex: /\b(nollywood|bbnaija|big brother naija|grammy|afrobeats|celebrity|box office|red carpet|album drop|music video|gossip|reality tv)\b/i,
  },
  {
    label: 'Sports & Football',
    regex: /\b(premier league|champions league|super eagles|afcon|fifa|world cup|uefa|la liga|nba|goalscorer|transfer window|matchday|penalty shootout|clean sheet)\b/i,
  },
  {
    label: 'General Crime & Security Incident',
    regex: /\b(armed robbery|kidnapp(?:ed|ing) suspect|efcc arraigns|money laundering|homicide|murder trial|drug trafficking|bandits attack|cult clash|police arrest)\b/i,
  },
  {
    label: 'General Politics / Elections',
    regex: /\b(senatorial primary|gubernatorial|apc|pdp|labour party|inec|impeachment|party defection|campaign rally|ward congress)\b/i,
  },
  {
    label: 'General Business / Markets / Crypto',
    regex: /\b(crude oil|opec|ngx all-share|forex|bitcoin|ethereum|cryptocurrency|quarterly dividend|stock market|central bank rate)\b/i,
  },
  {
    label: 'Unrelated Consumer Tech',
    regex: /\b(iphone review|galaxy unboxing|ps5|xbox|playstation|gaming gpu|netflix subscription)\b/i,
  },
];

export function canonicalizeArticleUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'utm_id',
      'fbclid',
      'gclid',
      'mc_cid',
      'mc_eid',
      'ref',
      'source',
    ];
    for (const p of trackingParams) {
      u.searchParams.delete(p);
    }
    u.hostname = u.hostname.toLowerCase();
    let str = u.toString();
    if (str.endsWith('/') && u.pathname !== '/') {
      str = str.slice(0, -1);
    }
    return str;
  } catch {
    return rawUrl.trim();
  }
}

export function normalizeTitleForDeduplication(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeDeduplicationHash(canonicalUrl: string, title: string): string {
  const base = `${canonicalUrl}|${normalizeTitleForDeduplication(title)}`;
  return crypto.createHash('sha256').update(base).digest('hex').slice(0, 32);
}

export function computeTitleFingerprint(title: string): string {
  return crypto
    .createHash('sha256')
    .update(normalizeTitleForDeduplication(title))
    .digest('hex')
    .slice(0, 24);
}

export function computeArticleDocId(dedupHash: string): string {
  return `intel-${dedupHash.slice(0, 20)}`;
}

function detectNigerianContext(text: string, source: IntelligenceSource, countryHint?: string): boolean {
  if (source.country === 'Nigeria' || countryHint?.toLowerCase() === 'nigeria') {
    return true;
  }
  return /\b(nigeria|nigerian|abuja|lagos|ibadan|kano|enugu|oyo|ogun|rivers|kaduna|jamb|utme|waec|neco|nabteb|nuc|nbte|ncce|tetfund|nelfund|asuu|unilag|uniben|oau|unn|nysc)\b/i.test(
    text
  );
}

function inferCategoryAndLevel(
  title: string,
  description: string,
  source: IntelligenceSource,
  isNigerian: boolean
): {
  category: EducationIntelligenceCategory;
  education_level: IntelligenceEducationLevel;
} {
  const text = `${title} ${description}`;

  // International scholarship first if non-Nigerian or explicitly abroad scholarship
  if (
    /\b(scholarship|fellowship|grant|funded masters|funded phd|chevening|commonwealth|erasmus|fulbright|daad)\b/i.test(
      text
    )
  ) {
    if (
      !isNigerian ||
      /\b(abroad|overseas|uk|united kingdom|usa|canada|germany|australia|europe|china|japan|chevening|erasmus|fulbright|commonwealth)\b/i.test(
        text
      )
    ) {
      return {
        category: 'International Scholarships and Study Opportunities',
        education_level: isNigerian ? 'University' : 'International',
      };
    }
    return {
      category: 'Scholarships and Grants',
      education_level: 'University',
    };
  }

  if (/\b(jamb|utme|caps|direct entry)\b/i.test(text)) {
    return { category: 'JAMB and UTME', education_level: 'Examination Body' };
  }
  if (/\b(waec|neco|nabteb|wassce|ssce|gce)\b/i.test(text)) {
    return { category: 'WAEC, NECO and NABTEB', education_level: 'Examination Body' };
  }
  if (/\b(timetable|exam date|results? released|check result|examination schedule)\b/i.test(text)) {
    return { category: 'Examination Timetables and Results', education_level: 'Examination Body' };
  }
  if (/\b(accreditation|approved programme|approved courses|unaccredited|licence|license)\b/i.test(text)) {
    return {
      category: 'Accreditation and Approved Programmes',
      education_level: /\bpolytechnic|nbte\b/i.test(text)
        ? 'Polytechnic'
        : /\bcollege of education|ncce\b/i.test(text)
          ? 'College of Education'
          : 'University',
    };
  }
  if (/\b(closure|closed|reopen|resumption|strike|asuu|asup|lockdown)\b/i.test(text)) {
    return {
      category: 'School Closures and Resumption',
      education_level: /\bprimary|secondary\b/i.test(text) ? 'Secondary & Primary' : 'University',
    };
  }
  if (/\b(tuition|school fees|levy|academic calendar|resumption date|semester)\b/i.test(text)) {
    return { category: 'School Fees and Academic Calendars', education_level: 'University' };
  }
  if (/\b(admission|admissions|matriculation|post[- ]utme|cut[- ]off|screening)\b/i.test(text)) {
    return { category: 'Admissions and Matriculation', education_level: 'University' };
  }
  if (/\b(edtech|educational technology|ai in education|digital classroom|cbt)\b/i.test(text)) {
    return { category: 'Educational Technology', education_level: isNigerian ? 'All' : 'International' };
  }
  if (/\b(online learning|mooc|coursera|udemy|skill|bootcamp|professional development|internship)\b/i.test(text)) {
    return {
      category: /\binternship|siwes|fellowship|trainee\b/i.test(text)
        ? 'Student Opportunities'
        : 'Online Learning and Professional Development',
      education_level: 'University',
    };
  }
  if (/\b(research|breakthrough|patent|grant|innovation|award|ranking|best graduating|academic achievement)\b/i.test(text)) {
    return {
      category: 'Research and Academic Achievements',
      education_level: isNigerian ? 'University' : 'International',
    };
  }
  if (/\b(policy|reform|bill|act|nelfund|student loan|curriculum|ministry of education|budget)\b/i.test(text)) {
    return {
      category: 'Education Policies and Reforms',
      education_level: isNigerian ? 'All' : 'International',
    };
  }
  if (/\b(polytechnic|nbte|monotechnic|nd|hnd)\b/i.test(text)) {
    return { category: 'Polytechnic Updates', education_level: 'Polytechnic' };
  }
  if (/\b(college of education|ncce|nce|teacher training)\b/i.test(text)) {
    return { category: 'College of Education Updates', education_level: 'College of Education' };
  }
  if (/\b(primary school|secondary school|unity school|ubec|pupil|high school)\b/i.test(text)) {
    return { category: 'Primary and Secondary School Updates', education_level: 'Secondary & Primary' };
  }
  if (/\b(university|vice[- ]chancellor|senate|campus|convocation)\b/i.test(text)) {
    return {
      category: isNigerian ? 'University Updates' : 'International Education News',
      education_level: isNigerian ? 'University' : 'International',
    };
  }

  if (!isNigerian) {
    return {
      category: 'International Education News',
      education_level: 'International',
    };
  }

  return {
    category: source.default_category || 'Nigerian Education News',
    education_level: source.education_level || 'All',
  };
}

export function classifyArticleDeterministic(
  raw: RawFetchedArticle,
  source: IntelligenceSource
): ClassificationOutcome {
  const combined = `${raw.title} ${raw.description}`.trim();

  // Match specific Nigerian institution if referenced
  let matchedInst: InstitutionMatcher | null = null;
  for (const inst of INSTITUTION_MATCHERS) {
    if (inst.patterns.some((p) => p.test(combined))) {
      matchedInst = inst;
      break;
    }
  }

  const isNigerian = detectNigerianContext(combined, source, raw.country_hint);
  const country = isNigerian ? 'Nigeria' : raw.country_hint || source.country || 'International';

  let strongHits = 0;
  const matchedTerms: string[] = [];
  for (const rx of STRONG_EDU_TERMS) {
    const m = combined.match(rx);
    if (m) {
      strongHits += 1;
      matchedTerms.push(m[0]);
    }
  }

  let moderateHits = 0;
  for (const rx of MODERATE_EDU_TERMS) {
    const m = combined.match(rx);
    if (m) {
      moderateHits += 1;
    }
  }

  const exclusionHits: string[] = [];
  for (const ex of NON_EDUCATION_EXCLUSION_PATTERNS) {
    if (ex.regex.test(combined)) {
      exclusionHits.push(ex.label);
    }
  }

  // Passing-mention guard: e.g. "Robbers strike near UNILAG gate" or "Celebrity visits primary school"
  const titleOnly = raw.title.toLowerCase();
  const titleHasStrongEdu = STRONG_EDU_TERMS.some((rx) => rx.test(titleOnly));
  const titleHasModerateEdu = MODERATE_EDU_TERMS.some((rx) => rx.test(titleOnly));
  const titleHasExclusion = NON_EDUCATION_EXCLUSION_PATTERNS.some((ex) => ex.regex.test(raw.title));

  let score = 0;
  if (source.is_official_source && source.verified_origin) {
    score += 40;
  } else if (source.source_kind === 'media' || source.source_kind === 'international') {
    score += 15;
  }
  score += Math.min(strongHits * 25, 60);
  score += Math.min(moderateHits * 10, 25);
  if (titleHasStrongEdu) score += 15;
  if (matchedInst) score += 10;

  if (exclusionHits.length > 0) {
    score -= exclusionHits.length * 35;
  }
  if (titleHasExclusion && !titleHasStrongEdu) {
    score -= 25;
  }
  score = Math.max(0, Math.min(100, score));

  const inferred = inferCategoryAndLevel(raw.title, raw.description, source, isNigerian);
  const finalLevel: IntelligenceEducationLevel = matchedInst
    ? matchedInst.level
    : inferred.education_level;

  let relevance_status: IntelligenceRelevanceStatus;
  let publication_status: IntelligencePublicationStatus;
  let relevance_reason: string;

  // Official verified Ministry/NUC/NBTE feeds are authoritative unless flagged as off-topic exclusion
  if (source.is_official_source && source.verified_origin && exclusionHits.length === 0) {
    relevance_status = 'relevant';
    publication_status = 'published';
    relevance_reason = `Verified official education authority bulletin (${source.name}).`;
  } else if (exclusionHits.length > 0 && strongHits <= 1) {
    relevance_status = 'rejected';
    publication_status = 'rejected';
    relevance_reason = `Excluded non-education subject detected (${exclusionHits.join(', ')}).`;
  } else if (!titleHasStrongEdu && !titleHasModerateEdu && strongHits === 0) {
    relevance_status = 'rejected';
    publication_status = 'rejected';
    relevance_reason = 'Insufficient education subject relevance in headline and summary.';
  } else if (score >= 55 && (strongHits >= 1 || (titleHasModerateEdu && moderateHits >= 2))) {
    relevance_status = 'relevant';
    publication_status = 'published';
    relevance_reason = matchedTerms.length
      ? `Matched core education indicators (${matchedTerms.slice(0, 3).join(', ')}).`
      : 'Verified education-sector reporting.';
  } else if (score >= 30) {
    relevance_status = 'uncertain';
    publication_status = 'pending_review';
    relevance_reason =
      exclusionHits.length > 0
        ? `Borderline education confidence with mixed signals (${exclusionHits.join(', ')}); queued for human editorial review.`
        : 'Moderate education confidence; placed in editorial review queue before publishing.';
  } else {
    relevance_status = 'rejected';
    publication_status = 'rejected';
    relevance_reason = 'Below strict education relevance threshold.';
  }

  const is_featured =
    publication_status === 'published' &&
    ((source.is_official_source && source.verified_origin) ||
      score >= 80 ||
      inferred.category === 'JAMB and UTME' ||
      inferred.category === 'Accreditation and Approved Programmes');

  return {
    relevance_status,
    relevance_score: score,
    relevance_reason,
    publication_status,
    category: inferred.category,
    education_level: finalLevel,
    country,
    institution_id: matchedInst?.id ?? null,
    institution_name: matchedInst?.name ?? null,
    is_featured,
  };
}
