import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { resolveProjectRoot } from './server/appPaths.ts';
import { intelligenceEngine } from './server/intelligenceEngine.ts';
import {
  requireCentralAdmin,
  requireIntelligenceAdmin,
  verifyFirebasePublicUser,
} from './server/intelligenceAuth.ts';
import {
  handleAdminAuthSetup,
  handleAdminAuthStatus,
  handleAdminAuthVerify,
} from './server/adminSecurity.ts';
import { checkRateLimit } from './server/rateLimit.ts';
import {
  DEFAULT_SCHOLARSHIP_PROVIDERS,
  OFFICIAL_SCHOLARSHIP_PORTAL_DIRECTORY,
  aggregateScholarshipProviders,
  validateCuratedScholarshipSubmission,
  type AggregatedScholarshipResult,
} from './server/scholarshipProviders.ts';
import { GLOBAL_ADMISSION_SYSTEMS } from './src/data/globalAdmissions.ts';
import {
  createWalletChallenge,
  disconnectWalletForUid,
  getMeAddressTransactions,
  getMeAdminNetworkOverview,
  getMeNetworkStatus,
  getMePassOAuthConfigStatus,
  getMePublicBalances,
  getWalletSessionForUid,
  lookupMeIdByAddress,
  lookupMeIdByDid,
  verifyMeTransactionHash,
  verifyWalletChallengeAndConnect,
  type WalletConnectionType,
} from './server/meNetwork.ts';
import {
  buildValidatedRewardClaimPreview,
  getRewardRegistryConfigStatus,
  verifyOnChainRewardClaim,
  type RewardActivityKind,
} from './server/rewardRegistry.ts';
import {
  submitAndAttestLearningAssessment,
  verifySubmittedLearningAttestation,
  type LearningAssessmentType,
} from './server/learningAttestation.ts';
import type {
  EducationIntelligenceCategory,
  IntelligenceArticle,
  IntelligencePublicationStatus,
  IntelligenceSourceKind,
} from './server/intelligenceTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const parsedPort = Number(process.env.PORT);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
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

const SCHOLARSHIP_CACHE_TTL_MS = 15 * 60 * 1000;

let cachedLiveScholarships: (AggregatedScholarshipResult & {
  expiresAt: number;
}) | null = null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: MODEL_NAME });
  });

  // ------------------------------------------------------------------
  // CENTRAL ADMIN SECURITY GATE ROUTES (TWO-LAYER VERIFICATION)
  // ------------------------------------------------------------------
  app.get('/api/admin-auth/status', handleAdminAuthStatus);
  app.post('/api/admin-auth/setup', handleAdminAuthSetup);
  app.post('/api/admin-auth/verify', handleAdminAuthVerify);

  app.get('/api/scholarships/providers', (_req: Request, res: Response) => {
    const healthById = new Map(
      (cachedLiveScholarships?.providers || []).map((p) => [p.id, p])
    );
    res.json({
      ok: true,
      lastCheckedAt: cachedLiveScholarships?.checkedAt || null,
      portalDirectory: OFFICIAL_SCHOLARSHIP_PORTAL_DIRECTORY,
      configuredProviders: DEFAULT_SCHOLARSHIP_PROVIDERS.map((p) => ({
        id: p.id,
        name: p.name,
        accessMethod: p.accessMethod,
        coverage: p.coverage,
        recordType: p.recordType,
        requiresAuth: p.requiresAuth,
        enabled: p.enabled,
        configured: p.configured(),
        status: !p.enabled
          ? 'disabled'
          : !p.configured()
          ? 'awaiting_configuration'
          : healthById.get(p.id)?.status || 'healthy',
        health: healthById.get(p.id) || null,
      })),
    });
  });

  app.get('/api/admissions/systems', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      primaryCountry: 'NG',
      systems: GLOBAL_ADMISSION_SYSTEMS,
    });
  });

  app.post('/api/scholarships/curated/validate', requireCentralAdmin, (req: Request, res: Response) => {
    const role = String((req as unknown as { adminUser?: { role?: string } }).adminUser?.role || 'editor');
    const result = validateCuratedScholarshipSubmission(req.body || {}, role);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.get('/api/scholarships/live', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === 'true';
    const now = Date.now();
    if (!forceRefresh && cachedLiveScholarships && now < cachedLiveScholarships.expiresAt) {
      res.json({
        ok: true,
        cached: true,
        stale: false,
        source: 'multi-provider',
        fetchedAt: cachedLiveScholarships.checkedAt,
        expiresAt: new Date(cachedLiveScholarships.expiresAt).toISOString(),
        providers: cachedLiveScholarships.providers,
        warnings: cachedLiveScholarships.warnings,
        duplicatesRemoved: cachedLiveScholarships.duplicatesRemoved,
        expiredRemoved: cachedLiveScholarships.expiredRemoved,
        items: cachedLiveScholarships.items,
      });
      return;
    }

    try {
      const aggregated = await aggregateScholarshipProviders(DEFAULT_SCHOLARSHIP_PROVIDERS, new Date());
      if (aggregated.items.length > 0) {
        const expiresAtMs = Date.now() + SCHOLARSHIP_CACHE_TTL_MS;
        cachedLiveScholarships = {
          ...aggregated,
          expiresAt: expiresAtMs,
        };
        res.json({
          ok: true,
          cached: false,
          stale: false,
          source: 'multi-provider',
          fetchedAt: aggregated.checkedAt,
          expiresAt: new Date(expiresAtMs).toISOString(),
          providers: aggregated.providers,
          warnings: aggregated.warnings,
          duplicatesRemoved: aggregated.duplicatesRemoved,
          expiredRemoved: aggregated.expiredRemoved,
          items: aggregated.items,
        });
        return;
      }

      if (cachedLiveScholarships) {
        res.json({
          ok: true,
          cached: true,
          stale: true,
          source: 'multi-provider',
          fetchedAt: cachedLiveScholarships.checkedAt,
          expiresAt: new Date(cachedLiveScholarships.expiresAt).toISOString(),
          errorCode: 'UPSTREAM_EMPTY',
          error: 'No live scholarship provider returned active listings during refresh.',
          warnings: [
            'Serving cached listings because no provider returned fresh opportunities.',
            ...aggregated.warnings,
          ],
          providers: aggregated.providers,
          duplicatesRemoved: cachedLiveScholarships.duplicatesRemoved,
          expiredRemoved: cachedLiveScholarships.expiredRemoved,
          items: cachedLiveScholarships.items,
        });
        return;
      }

      res.status(502).json({
        ok: false,
        cached: false,
        stale: false,
        source: 'multi-provider',
        checkedAt: aggregated.checkedAt,
        errorCode: 'UPSTREAM_EMPTY',
        error: 'No configured live scholarship provider returned active listings.',
        providers: aggregated.providers,
        warnings: aggregated.warnings,
        items: [],
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach configured live scholarship sources.';
      const checkedAt = new Date().toISOString();
      res.status(502).json({
        ok: false,
        cached: false,
        stale: false,
        source: 'multi-provider',
        checkedAt,
        errorCode: 'UPSTREAM_HTTP_ERROR',
        error: message,
        providers: [],
        warnings: [message],
        items: [],
      });
    }
  });

  // ------------------------------------------------------------------
  // AUTOMATED EDUCATION INTELLIGENCE CENTRE ROUTES
  // ------------------------------------------------------------------

  app.get('/api/intelligence/articles', (req: Request, res: Response) => {
    const articles = intelligenceEngine.listPublicArticles({
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      country: typeof req.query.country === 'string' ? req.query.country : undefined,
      institution_id:
        typeof req.query.institution_id === 'string' ? req.query.institution_id : undefined,
      education_level:
        typeof req.query.education_level === 'string' ? req.query.education_level : undefined,
      source_id: typeof req.query.source_id === 'string' ? req.query.source_id : undefined,
      official_only: req.query.official_only === 'true',
      date_from: typeof req.query.date_from === 'string' ? req.query.date_from : undefined,
      date_to: typeof req.query.date_to === 'string' ? req.query.date_to : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 160,
    });
    const sources = intelligenceEngine.getPublicSourcesSummary();
    const overview = intelligenceEngine.getAdminOverview();
    res.json({
      ok: true,
      articles,
      sources,
      meta: {
        total_published: overview.stats.published_count,
        last_sync_at: overview.stats.last_sync_at,
        last_sync_status: overview.stats.last_sync_status,
        next_sync_at: overview.stats.next_sync_at,
        sync_interval_minutes: overview.stats.sync_interval_minutes,
        healthy_sources: overview.stats.healthy_sources,
        degraded_sources: overview.stats.degraded_sources,
        failed_sources: overview.stats.failed_sources,
        disabled_sources: overview.stats.disabled_sources,
        unconfigured_sources: overview.stats.unconfigured_sources,
        storage_healthy: overview.stats.storage_healthy,
        storage_mode: overview.stats.storage_mode,
        storage_error: overview.stats.storage_error,
      },
    });
  });

  app.get('/api/intelligence/admin/overview', requireIntelligenceAdmin, (_req: Request, res: Response) => {
    const overview = intelligenceEngine.getAdminOverview();
    res.json({ ok: true, ...overview });
  });

  let lastManualSyncRequestMs = 0;
  app.post('/api/intelligence/admin/sync', requireIntelligenceAdmin, async (_req: Request, res: Response) => {
    const now = Date.now();
    if (now - lastManualSyncRequestMs < 10_000) {
      res.status(429).json({
        ok: false,
        error: 'Please wait at least 10 seconds between manual sync requests.',
      });
      return;
    }
    lastManualSyncRequestMs = now;
    try {
      const log = await intelligenceEngine.runSyncCycle('manual');
      const overview = intelligenceEngine.getAdminOverview();
      res.json({ ok: true, log, ...overview });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Sync cycle failed.',
      });
    }
  });

  app.post('/api/intelligence/cron-sync', async (req: Request, res: Response) => {
    const configuredSecret = (process.env.INTELLIGENCE_CRON_SECRET || '').trim();
    if (!configuredSecret) {
      res.status(503).json({
        ok: false,
        error: 'INTELLIGENCE_CRON_SECRET is not configured on the server.',
      });
      return;
    }
    const provided = String(req.headers['x-cron-secret'] || '');
    if (!provided || provided !== configuredSecret) {
      res.status(401).json({ ok: false, error: 'Unauthorized cron trigger.' });
      return;
    }
    const log = await intelligenceEngine.runSyncCycle('cron');
    res.json({ ok: true, log });
  });

  app.patch(
    '/api/intelligence/admin/sources/:sourceId',
    requireIntelligenceAdmin,
    (req: Request, res: Response) => {
      const sourceId = String(req.params.sourceId || '').trim();
      const { enabled } = req.body as { enabled?: unknown };
      if (typeof enabled !== 'boolean') {
        res.status(400).json({ ok: false, error: 'Field "enabled" must be a boolean.' });
        return;
      }
      try {
        const updated = intelligenceEngine.toggleSource(sourceId, enabled);
        res.json({ ok: true, source: updated });
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to update source.',
        });
      }
    }
  );

  app.post(
    '/api/intelligence/admin/sources',
    requireIntelligenceAdmin,
    async (req: Request, res: Response) => {
      const body = req.body as {
        name?: string;
        feed_url?: string;
        website_url?: string;
        country?: string;
        default_category?: EducationIntelligenceCategory;
        education_level?: IntelligenceArticle['education_level'];
        source_kind?: IntelligenceSourceKind;
      };
      if (!body?.name?.trim() || !body?.feed_url?.trim()) {
        res.status(400).json({
          ok: false,
          error: 'Source name and RSS/Atom feed URL are required.',
        });
        return;
      }
      try {
        const created = await intelligenceEngine.addCustomRssSource({
          name: body.name,
          feed_url: body.feed_url,
          website_url: body.website_url,
          country: body.country || 'Nigeria',
          default_category: body.default_category || 'Nigerian Education News',
          education_level: body.education_level || 'All',
          source_kind: body.source_kind || 'media',
        });
        res.status(201).json({ ok: true, source: created });
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to register RSS feed.',
        });
      }
    }
  );

  app.patch(
    '/api/intelligence/admin/articles/:articleId',
    requireIntelligenceAdmin,
    (req: Request, res: Response) => {
      const articleId = String(req.params.articleId || '').trim();
      const body = req.body as {
        publication_status?: IntelligencePublicationStatus;
        category?: EducationIntelligenceCategory;
        is_featured?: boolean;
        flag_reason?: string | null;
      };
      try {
        const updated = intelligenceEngine.moderateArticle(
          articleId,
          req.adminCaller?.email || 'admin',
          body
        );
        res.json({ ok: true, article: updated });
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to moderate article.',
        });
      }
    }
  );

  // ------------------------------------------------------------------
  // META EARTH (ME) NETWORK, ME PASS & ME ID VERIFICATION ROUTES
  // ------------------------------------------------------------------

  app.get('/api/me/network/status', async (req: Request, res: Response) => {
    const ipKey = `me-net:${req.ip || 'unknown'}`;
    const rl = checkRateLimit(ipKey, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many network status checks. Try again in ${rl.retryAfterSeconds}s.`,
      });
      return;
    }
    const force = req.query.refresh === 'true';
    try {
      const status = await getMeNetworkStatus(force);
      res.json(status);
    } catch (err) {
      res.status(502).json({
        ok: false,
        healthy: false,
        environment: 'testnet',
        chainId: 'mechain_400-1',
        error: err instanceof Error ? err.message : 'Unable to check Meta Earth testnet status.',
      });
    }
  });

  app.get('/api/me/identity/lookup', async (req: Request, res: Response) => {
    const ipKey = `me-lookup:${req.ip || 'unknown'}`;
    const rl = checkRateLimit(ipKey, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Rate limit reached for ME ID lookups. Try again in ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const address = typeof req.query.address === 'string' ? req.query.address.trim() : '';
    const did = typeof req.query.did === 'string' ? req.query.did.trim() : '';

    if (!address && !did) {
      res.status(400).json({
        ok: false,
        error: 'Provide either "address" (me1... or 0x...) or "did" (ME ID) query parameter.',
      });
      return;
    }

    if (address) {
      const lookup = await lookupMeIdByAddress(address);
      const balances =
        lookup.convertedMeAddress ? await getMePublicBalances(lookup.convertedMeAddress) : null;
      const statusCode =
        lookup.status === 'lookup_failed' && lookup.error?.startsWith('Invalid wallet') ? 400 : 200;
      res.status(statusCode).json({
        ...lookup,
        balances,
        readOnly: true,
        ownershipVerified: false,
      });
      return;
    }

    const lookup = await lookupMeIdByDid(did);
    const balances =
      lookup.record?.address ? await getMePublicBalances(lookup.record.address) : null;
    const statusCode =
      lookup.status === 'lookup_failed' && lookup.error?.startsWith('Invalid ME ID') ? 400 : 200;
    res.status(statusCode).json({
      ...lookup,
      balances,
      readOnly: true,
      ownershipVerified: false,
    });
  });

  app.get('/api/me/wallet/session', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const refresh = req.query.refresh === 'true';
    const session = await getWalletSessionForUid(authResult.user.uid, refresh);
    const networkStatus = await getMeNetworkStatus(false);

    if (!session) {
      res.json({
        ok: true,
        connected: false,
        uid: authResult.user.uid,
        mePassOAuth: getMePassOAuthConfigStatus(),
        network: {
          environment: 'testnet',
          chainId: networkStatus.chainId,
          healthy: networkStatus.healthy,
          latestBlockHeight: networkStatus.latestBlockHeight,
        },
        persistence: {
          persistedToFirestore: false,
          mode: 'session_verified',
          reason:
            'Firebase Admin Firestore backend writes require GCP IAM roles/datastore.user; firestore.rules protects wallet fields from unverified client writes.',
        },
      });
      return;
    }

    res.json({
      ok: true,
      mePassOAuth: getMePassOAuthConfigStatus(),
      ...session,
    });
  });

  app.post('/api/me/wallet/challenge', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`me-ch:${authResult.user.uid}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many wallet challenge requests. Wait ${rl.retryAfterSeconds}s before trying again.`,
      });
      return;
    }

    const body = req.body as { address?: unknown; walletType?: unknown };
    const address = typeof body?.address === 'string' ? body.address.trim() : '';
    const walletType = (
      typeof body?.walletType === 'string' ? body.walletType.trim() : ''
    ) as WalletConnectionType;

    const result = createWalletChallenge({
      uid: authResult.user.uid,
      email: authResult.user.email,
      address,
      walletType,
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    res.json({ ok: true, challenge: result.challenge });
  });

  app.post('/api/me/wallet/verify', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`me-ver:${authResult.user.uid}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many signature verification attempts. Wait ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as {
      challengeId?: unknown;
      signature?: unknown;
      pubkeyBase64?: unknown;
      pubkeyType?: unknown;
    };

    const result = await verifyWalletChallengeAndConnect({
      uid: authResult.user.uid,
      challengeId: typeof body?.challengeId === 'string' ? body.challengeId : '',
      signature: typeof body?.signature === 'string' ? body.signature : '',
      pubkeyBase64: typeof body?.pubkeyBase64 === 'string' ? body.pubkeyBase64 : undefined,
      pubkeyType: typeof body?.pubkeyType === 'string' ? body.pubkeyType : undefined,
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    res.json({
      ok: true,
      mePassOAuth: getMePassOAuthConfigStatus(),
      ...result.session,
    });
  });

  app.post('/api/me/wallet/disconnect', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const disconnected = disconnectWalletForUid(authResult.user.uid);
    res.json({
      ok: true,
      disconnected,
      connected: false,
    });
  });

  app.get('/api/me/wallet/transactions', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`me-tx:${authResult.user.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many transaction history requests. Wait ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const session = await getWalletSessionForUid(authResult.user.uid, false);
    if (!session) {
      res.json({
        ok: true,
        connected: false,
        transactions: [],
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 10;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 10;
    const result = await getMeAddressTransactions(session.derivedMeAddress, limit);

    res.status(result.ok ? 200 : 502).json({
      ...result,
      connected: true,
      walletAddress: session.walletAddress,
      derivedMeAddress: session.derivedMeAddress,
      walletType: session.walletType,
    });
  });

  app.get('/api/me/transactions/verify', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`me-txv:${authResult.user.uid}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many transaction verification requests. Wait ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const hash = typeof req.query.hash === 'string' ? req.query.hash.trim() : '';
    if (!hash) {
      res.status(400).json({
        ok: false,
        status: 'invalid_hash',
        confirmed: false,
        queryHash: '',
        normalizedHash: null,
        message: 'Provide a "hash" query parameter.',
        transaction: null,
        error: 'Provide a "hash" query parameter.',
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    const verification = await verifyMeTransactionHash(hash);
    const httpStatus =
      verification.status === 'invalid_hash'
        ? 400
        : verification.status === 'network_unavailable'
          ? 503
          : 200;
    res.status(httpStatus).json(verification);
  });

  app.get('/api/me/admin/network', requireCentralAdmin, async (req: Request, res: Response) => {
    const force = req.query.refresh === 'true';
    try {
      const overview = await getMeAdminNetworkOverview(force);
      res.json(overview);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to retrieve Meta Earth network monitoring overview.',
      });
    }
  });

  // ------------------------------------------------------------------
  // PHASE C.2: SERVER-ATTESTED LEARNING ASSESSMENT GRADING
  // ------------------------------------------------------------------
  app.post('/api/academy/submit-assessment', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`academy-grade:${authResult.user.uid}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many assessment submissions. Wait ${rl.retryAfterSeconds}s before trying again.`,
      });
      return;
    }

    const body = (req.body || {}) as {
      assessmentType?: unknown;
      activityId?: unknown;
      answers?: unknown;
      completedLessonIds?: unknown;
    };

    const assessmentType =
      typeof body.assessmentType === 'string' ? body.assessmentType.trim() : '';
    const activityId = typeof body.activityId === 'string' ? body.activityId.trim() : '';

    if (assessmentType !== 'course_assessment' && assessmentType !== 'practice_quiz') {
      res.status(400).json({
        ok: false,
        error: 'Invalid assessmentType. Expected "course_assessment" or "practice_quiz".',
      });
      return;
    }

    const graded = await submitAndAttestLearningAssessment({
      uid: authResult.user.uid,
      assessmentType: assessmentType as LearningAssessmentType,
      activityId,
      answers: body.answers,
      completedLessonIds: body.completedLessonIds,
    });

    res.status(graded.status).json(graded);
  });

  app.post('/api/academy/verify-attestation', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`academy-verify:${authResult.user.uid}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many attestation verification requests. Wait ${rl.retryAfterSeconds}s before trying again.`,
      });
      return;
    }

    const body = (req.body || {}) as {
      attestation?: unknown;
      canonicalActivityId?: unknown;
      consumeNonce?: unknown;
    };

    const expectedCanonicalActivityId =
      typeof body.canonicalActivityId === 'string' && body.canonicalActivityId.trim()
        ? body.canonicalActivityId.trim()
        : undefined;

    const result = verifySubmittedLearningAttestation({
      record: body.attestation,
      expectedUid: authResult.user.uid,
      expectedCanonicalActivityId,
      consumeNonce: body.consumeNonce === false ? false : true,
    });

    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        verified: false,
        code: result.code,
        error: result.error,
      });
      return;
    }

    res.json({
      ok: true,
      verified: true,
      authority: result.authority,
      persistenceMode: result.persistenceMode,
      attestationId: result.record.attestationId,
      canonicalActivityId: result.record.canonicalActivityId,
      scorePercent: result.record.scorePercent,
      serverAuthoritativeRewardUnits: result.record.serverAuthoritativeRewardUnits,
      expiresAt: result.record.expiresAt,
    });
  });

  // ------------------------------------------------------------------
  // PHASE C: REWARD REGISTRY READINESS, VALIDATION & VERIFICATION HOOKS
  // (Pre-deployment: never deploys, signs, or issues live on-chain claims)
  // ------------------------------------------------------------------

  app.get('/api/me/rewards/registry-status', (req: Request, res: Response) => {
    const rl = checkRateLimit(`me-reg-status:${req.ip || 'unknown'}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many registry status requests. Try again in ${rl.retryAfterSeconds}s.`,
      });
      return;
    }
    res.json(getRewardRegistryConfigStatus());
  });

  app.post('/api/me/rewards/validate-claim-preview', async (req: Request, res: Response) => {
    const authResult = await verifyFirebasePublicUser(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rl = checkRateLimit(`me-reg-preview:${authResult.user.uid}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many claim validation requests. Wait ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as { activityKind?: unknown; activityId?: unknown };
    const activityKind = typeof body?.activityKind === 'string' ? body.activityKind.trim() : '';
    const activityId = typeof body?.activityId === 'string' ? body.activityId.trim() : '';

    const allowedKinds = new Set<string>([
      'course_completion',
      'quiz_completion',
      'verified_learning_contribution',
      'educational_resource_contribution',
      'community_participation',
      'academic_achievement',
    ]);

    if (!allowedKinds.has(activityKind)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid educational reward activityKind.',
      });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.slice('Bearer '.length).trim();

    const preview = await buildValidatedRewardClaimPreview({
      uid: authResult.user.uid,
      idToken,
      activityKind: activityKind as RewardActivityKind,
      activityId,
    });

    res.status(preview.status).json(preview);
  });

  app.get('/api/me/rewards/verify-claim', async (req: Request, res: Response) => {
    const rl = checkRateLimit(`me-reg-verify:${req.ip || 'unknown'}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Too many reward claim verification requests. Wait ${rl.retryAfterSeconds}s.`,
      });
      return;
    }

    const claimId = typeof req.query.claimId === 'string' ? req.query.claimId.trim() : '';
    const result = await verifyOnChainRewardClaim(claimId);
    const httpStatus =
      result.status === 'invalid_claim_id'
        ? 400
        : result.status === 'network_unavailable'
          ? 503
          : 200;
    res.status(httpStatus).json(result);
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

  const projectRoot = resolveProjectRoot(__dirname);
  const distDir = path.resolve(projectRoot, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndexPath);
  const isCompiledBundle = path.basename(__filename) === 'server.mjs';
  const isProd =
    hasDistBuild &&
    (isCompiledBundle ||
      process.env.NODE_ENV === 'production' ||
      process.env.npm_lifecycle_event === 'start');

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
    intelligenceEngine.startScheduler(true);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduSphere server:', err);
  process.exit(1);
});
