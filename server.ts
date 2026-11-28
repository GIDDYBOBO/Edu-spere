import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

interface CandidateInstitutionPayload {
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

interface StudentProfilePayload {
  studentName?: string;
  interests: string[];
  customInterestNotes?: string;
  strongSubjects: string[];
  utmeScoreEstimate?: number | null;
  preferredSector: string;
  preferredRegionOrState: string;
  budgetPreference: string;
  careerGoals?: string;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isTransient = status === 429 || (typeof status === 'number' && status >= 500);
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  const status = (err as { status?: number })?.status;

  if (
    status === 403 ||
    status === 401 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message:
        'Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }

  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'The AI Career Guide is currently experiencing high demand. Please wait a few seconds and try again.',
    };
  }

  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      message:
        'The configured Gemini model could not be reached. Please verify server model configuration.',
    };
  }

  return {
    status: 500,
    message: `Unable to generate career recommendations right now: ${rawMessage}`,
  };
}

const careerGuideResponseSchema = {
  type: Type.OBJECT,
  properties: {
    careerSummary: {
      type: Type.STRING,
      description:
        'A clear, encouraging 2-3 sentence Nigerian academic and career roadmap synthesis tailored to the student profile.',
    },
    recommendedCourseClusters: {
      type: Type.ARRAY,
      description: '3 to 4 recommended Nigerian tertiary course clusters aligned with student strengths and interests.',
      items: {
        type: Type.OBJECT,
        properties: {
          clusterTitle: { type: Type.STRING },
          matchStrength: {
            type: Type.STRING,
            description: 'One of: Strong Match, High Potential, or Complementary Fit',
          },
          whyItFits: { type: Type.STRING },
          recommendedCourses: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Specific Nigerian degree/diploma programmes (e.g. B.Sc. Computer Science, B.Eng. Civil Engineering, HND Accountancy).',
          },
          jambSubjectCombination: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact 4-subject JAMB UTME combination starting with Use of English.',
          },
          oLevelCoreSubjects: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '5 required WAEC/NECO/NABTEB credit subjects.',
          },
          typicalUtmeCutOffRange: {
            type: Type.STRING,
            description: 'Typical Nigerian UTME cut-off range (e.g. 200 - 250+).',
          },
          careerPathways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 realistic career roles in Nigeria and globally.',
          },
        },
        required: [
          'clusterTitle',
          'matchStrength',
          'whyItFits',
          'recommendedCourses',
          'jambSubjectCombination',
          'oLevelCoreSubjects',
          'typicalUtmeCutOffRange',
          'careerPathways',
        ],
      },
    },
    prospectiveUniversities: {
      type: Type.ARRAY,
      description: '5 to 6 prospective Nigerian universities or polytechnics tailored to the student profile.',
      items: {
        type: Type.OBJECT,
        properties: {
          institutionId: {
            type: Type.STRING,
            description: 'Exact id string from the provided candidateInstitutions list, or empty string if not in the list.',
          },
          institutionName: { type: Type.STRING },
          acronym: { type: Type.STRING },
          sectorLabel: {
            type: Type.STRING,
            description: 'e.g. Federal University, State University, Private University, Federal Polytechnic',
          },
          state: { type: Type.STRING },
          recommendedProgramme: { type: Type.STRING },
          estimatedCutOff: { type: Type.STRING },
          admissionFit: {
            type: Type.STRING,
            description: 'One of: Strong Match, Target Reach, or Safe Choice',
          },
          reasonForRecommendation: { type: Type.STRING },
        },
        required: [
          'institutionId',
          'institutionName',
          'acronym',
          'sectorLabel',
          'state',
          'recommendedProgramme',
          'estimatedCutOff',
          'admissionFit',
          'reasonForRecommendation',
        ],
      },
    },
    actionPlanSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '4 concise, practical next steps covering JAMB UTME, O-Level subjects, Post-UTME, and CAPS.',
    },
    followUpQuestionPrompt: {
      type: Type.STRING,
      description: 'One helpful follow-up question the student can ask to narrow down choices.',
    },
  },
  required: [
    'careerSummary',
    'recommendedCourseClusters',
    'prospectiveUniversities',
    'actionPlanSteps',
    'followUpQuestionPrompt',
  ],
};

const refineResponseSchema = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description: 'Clear, helpful plain-text guidance answering the student follow-up question in the Nigerian higher-education context.',
    },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 concise follow-up question ideas.',
    },
  },
  required: ['answer', 'suggestedFollowUps'],
};

const SCHOLARSHIP_FEED_BASE = 'https://www.scholarshipregion.com/wp-json/wp/v2';
const SCHOLARSHIP_CACHE_TTL_MS = 15 * 60 * 1000;

export type ScholarshipTierCategory =
  | 'Secondary School'
  | 'Undergraduate & Tertiary'
  | 'Internships'
  | 'Masters'
  | 'PhD'
  | 'Research & Other';

export interface LiveScholarshipFeedItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  publishedAt: string;
  categories: string[];
  tierCategory: ScholarshipTierCategory;
  priorityOrder: number;
  imageUrl?: string;
  sourceName: string;
}

let cachedLiveScholarships: {
  fetchedAt: string;
  expiresAt: number;
  items: LiveScholarshipFeedItem[];
} | null = null;

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&ndash;': '–',
    '&mdash;': '—',
    '&rsquo;': '’',
    '&lsquo;': '‘',
    '&rdquo;': '”',
    '&ldquo;': '“',
    '&hellip;': '…',
  };
  return input
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/&[a-zA-Z0-9]+;/g, (entity) => named[entity] ?? entity);
}

function stripHtmlToPlainText(html: string): string {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyScholarshipTier(
  title: string,
  summary: string,
  categories: string[]
): { tierCategory: ScholarshipTierCategory; priorityOrder: number } {
  const haystack = `${title} ${summary} ${categories.join(' ')}`.toLowerCase();

  if (/\b(secondary|high school|ssce|waec|neco|junior secondary|jss|sss)\b/.test(haystack)) {
    return { tierCategory: 'Secondary School', priorityOrder: 1 };
  }
  if (
    /\b(undergraduate|bachelor|b\.sc|bsc|b\.eng|hnd|polytechnic|tertiary|college student|first degree|100 level|200 level|300 level|jupeb)\b/.test(
      haystack
    )
  ) {
    return { tierCategory: 'Undergraduate & Tertiary', priorityOrder: 2 };
  }
  if (/\b(intern|internship|siwes|industrial training|graduate trainee|apprenticeship)\b/.test(haystack)) {
    return { tierCategory: 'Internships', priorityOrder: 3 };
  }
  if (/\b(master|masters|m\.sc|msc|mba|postgraduate diploma)\b/.test(haystack)) {
    return { tierCategory: 'Masters', priorityOrder: 4 };
  }
  if (/\b(phd|doctoral|doctorate|d\.phil)\b/.test(haystack)) {
    return { tierCategory: 'PhD', priorityOrder: 5 };
  }
  return { tierCategory: 'Research & Other', priorityOrder: 6 };
}

async function fetchWpPosts(url: string): Promise<any[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'EduSphereNigeria/1.0 (+https://edusphere.ng)',
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const json = await resp.json();
    return Array.isArray(json) ? json : [];
  } finally {
    clearTimeout(timeout);
  }
}

async function loadLiveScholarshipsFromSource(): Promise<LiveScholarshipFeedItem[]> {
  // Fetch general latest posts plus category/search-focused batches for Secondary, Undergrad & Internships
  const [latestPosts, secondaryPosts, undergradPosts, internshipPosts] = await Promise.allSettled([
    fetchWpPosts(`${SCHOLARSHIP_FEED_BASE}/posts?per_page=35&_embed`),
    fetchWpPosts(`${SCHOLARSHIP_FEED_BASE}/posts?search=secondary&per_page=10&_embed`),
    fetchWpPosts(`${SCHOLARSHIP_FEED_BASE}/posts?search=undergraduate&per_page=15&_embed`),
    fetchWpPosts(`${SCHOLARSHIP_FEED_BASE}/posts?search=internship&per_page=12&_embed`),
  ]);

  const rawMap = new Map<number, any>();
  for (const settled of [secondaryPosts, undergradPosts, internshipPosts, latestPosts]) {
    if (settled.status === 'fulfilled') {
      for (const post of settled.value) {
        if (post && typeof post.id === 'number' && !rawMap.has(post.id)) {
          rawMap.set(post.id, post);
        }
      }
    }
  }

  if (rawMap.size === 0) {
    throw new Error('Unable to retrieve posts from scholarshipregion.com');
  }

  const items: LiveScholarshipFeedItem[] = [];
  for (const post of rawMap.values()) {
    const title = stripHtmlToPlainText(post?.title?.rendered || '');
    if (!title) continue;
    const summary = stripHtmlToPlainText(post?.excerpt?.rendered || '').slice(0, 320);
    const link = typeof post?.link === 'string' && post.link.startsWith('https://')
      ? post.link
      : 'https://www.scholarshipregion.com/';

    const embeddedTerms = Array.isArray(post?._embedded?.['wp:term'])
      ? post._embedded['wp:term'].flat()
      : [];
    const categories = embeddedTerms
      .map((t: any) => stripHtmlToPlainText(t?.name || ''))
      .filter((name: string) => Boolean(name))
      .slice(0, 5);

    const mediaObj = Array.isArray(post?._embedded?.['wp:featuredmedia'])
      ? post._embedded['wp:featuredmedia'][0]
      : undefined;
    const imageUrl =
      typeof mediaObj?.source_url === 'string' && mediaObj.source_url.startsWith('https://')
        ? mediaObj.source_url
        : undefined;

    const { tierCategory, priorityOrder } = classifyScholarshipTier(title, summary, categories);

    items.push({
      id: `sr-${post.id}`,
      title,
      summary,
      link,
      publishedAt: String(post?.date || new Date().toISOString()),
      categories,
      tierCategory,
      priorityOrder,
      imageUrl,
      sourceName: 'ScholarshipRegion.com',
    });
  }

  // Strictly sort: Secondary (1), Undergraduate & Tertiary (2), Internships (3), then Masters (4), PhD (5), Research & Other (6)
  items.sort((a, b) => {
    if (a.priorityOrder !== b.priorityOrder) {
      return a.priorityOrder - b.priorityOrder;
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  return items;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: MODEL_NAME });
  });

  app.get('/api/scholarships/live', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === 'true';
    const now = Date.now();
    if (!forceRefresh && cachedLiveScholarships && now < cachedLiveScholarships.expiresAt) {
      res.json({
        ok: true,
        cached: true,
        source: 'scholarshipregion.com',
        fetchedAt: cachedLiveScholarships.fetchedAt,
        items: cachedLiveScholarships.items,
      });
      return;
    }

    try {
      const items = await loadLiveScholarshipsFromSource();
      const fetchedAt = new Date().toISOString();
      cachedLiveScholarships = {
        fetchedAt,
        expiresAt: Date.now() + SCHOLARSHIP_CACHE_TTL_MS,
        items,
      };
      res.json({
        ok: true,
        cached: false,
        source: 'scholarshipregion.com',
        fetchedAt,
        items,
      });
    } catch (err: unknown) {
      if (cachedLiveScholarships) {
        res.json({
          ok: true,
          cached: true,
          stale: true,
          source: 'scholarshipregion.com',
          fetchedAt: cachedLiveScholarships.fetchedAt,
          items: cachedLiveScholarships.items,
        });
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to reach ScholarshipRegion feed';
      res.status(502).json({
        ok: false,
        source: 'scholarshipregion.com',
        error: message,
        items: [],
      });
    }
  });

  app.post('/api/career-guide', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to activate the AI Career Guide.',
      });
      return;
    }

    const body = req.body as {
      profile?: StudentProfilePayload;
      candidateInstitutions?: CandidateInstitutionPayload[];
    };

    const profile = body?.profile;
    const candidateInstitutions = Array.isArray(body?.candidateInstitutions)
      ? body.candidateInstitutions.slice(0, 55)
      : [];

    if (!profile || (!profile.interests?.length && !profile.customInterestNotes?.trim())) {
      res.status(400).json({
        error: 'Please select at least one interest area or describe your career interests.',
      });
      return;
    }

    const systemInstruction = [
      'You are EduSphere Nigeria Academic & Career Advisor, an expert counselor on Nigerian higher education, JAMB UTME/Direct Entry subject combinations, WAEC/NECO/NABTEB O-Level rules, and NUC/NBTE/NCCE-accredited universities and polytechnics.',
      'Recommend 3 to 4 well-structured course clusters and 5 to 6 realistic prospective Nigerian universities or polytechnics.',
      'Whenever recommending an institution that appears in the provided Verified Candidate Institutions list, copy its exact `institutionId`, `institutionName`, `acronym`, and `state`. Never invent fake institution IDs; use an empty string "" only if recommending a real accredited Nigerian institution not present in the provided snippet.',
      'Respect Nigerian admission realities and official JAMB Policy Meeting minimums: Universities and Colleges of Nursing Sciences have a national minimum floor of 150, while Polytechnics (ND), Monotechnics, and Colleges of Education (NCE) have a national minimum floor of 100 (individual institutions may set higher merit cut-offs); JAMB UTME requires Use of English plus 3 relevant subjects; MBBS/Law require 5 single-sitting O-Level credits; Federal Universities have lower municipal charges than Private Universities.',
      'Keep explanations crisp, realistic, supportive, and grounded in Nigerian academic standards without markdown formatting characters.',
    ].join(' ');

    const promptPayload = {
      studentProfile: {
        interests: profile.interests,
        customInterestNotes: profile.customInterestNotes || '',
        strongSubjects: profile.strongSubjects,
        utmeScoreEstimate: profile.utmeScoreEstimate ?? 'Not yet taken / undecided',
        preferredSector: profile.preferredSector,
        preferredRegionOrState: profile.preferredRegionOrState,
        budgetPreference: profile.budgetPreference,
        careerGoals: profile.careerGoals || '',
      },
      verifiedCandidateInstitutions: candidateInstitutions,
    };

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Analyse this Nigerian student profile and generate tailored course clusters and prospective Nigerian universities:\n\n${JSON.stringify(
            promptPayload
          )}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: careerGuideResponseSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'The AI Career Guide returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ recommendation: parsed, model: MODEL_NAME });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/career-guide/refine', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to ask follow-up questions.',
      });
      return;
    }

    const body = req.body as {
      profile?: StudentProfilePayload;
      currentPlan?: unknown;
      question?: string;
      history?: Array<{ role: 'student' | 'advisor'; text: string }>;
    };

    const question = (body?.question || '').trim();
    if (!question) {
      res.status(400).json({ error: 'Please enter a follow-up question.' });
      return;
    }

    const systemInstruction =
      'You are EduSphere Nigeria Academic & Career Advisor. Answer the student follow-up question directly, accurately, and concisely using Nigerian JAMB, WAEC/NECO, NUC/NBTE, and university tuition/cut-off context. Use clear plain text paragraphs or numbered lines without markdown asterisks.';

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: JSON.stringify({
            studentProfile: body.profile,
            priorRecommendations: body.currentPlan,
            recentConversation: (body.history || []).slice(-6),
            followUpQuestion: question,
          }),
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: refineResponseSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndexPath));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduSphere Nigeria server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduSphere server:', err);
  process.exit(1);
});
