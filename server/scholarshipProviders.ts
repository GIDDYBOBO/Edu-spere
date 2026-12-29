import type {
  LiveScholarshipPost,
  LiveScholarshipTier,
  Scholarship,
  ScholarshipFundingType,
  ScholarshipProviderErrorCode,
  ScholarshipProviderHealth,
  ScholarshipProviderHealthStatus,
} from '../src/types/index.ts';

export interface ScholarshipProvider {
  id: string;
  name: string;
  accessMethod: ScholarshipProviderHealth['accessMethod'];
  coverage: string;
  recordType: 'opportunity' | 'announcement';
  requiresAuth: boolean;
  envVarName?: string;
  enabled: boolean;
  configured(): boolean;
  load(): Promise<LiveScholarshipPost[]>;
}

export class ScholarshipUpstreamError extends Error {
  public readonly code: ScholarshipProviderErrorCode;
  public readonly retryable: boolean;

  constructor(code: ScholarshipProviderErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'ScholarshipUpstreamError';
    this.code = code;
    this.retryable = retryable;
  }
}

export const OFFICIAL_SCHOLARSHIP_PORTAL_DIRECTORY = [
  {
    id: 'cscuk',
    name: 'Commonwealth Scholarship Commission in the UK (CSC)',
    countryOrRegion: 'United Kingdom (Commonwealth Citizens)',
    website: 'https://cscuk.fcdo.gov.uk/',
    accessMethod: 'rss_feed' as const,
    feedOrEndpoint: 'https://cscuk.fcdo.gov.uk/feed/',
    automatedAccess: 'Permitted public RSS feed for news/announcements; no structured scholarship deadline API.',
    authRequired: false,
    updateFrequency: 'As published by CSC UK',
    limitations: 'RSS feed delivers official news and alumni updates, not structured open application deadlines or eligibility JSON.',
  },
  {
    id: 'chevening',
    name: 'Chevening (UK Government Scholarships)',
    countryOrRegion: 'United Kingdom (160+ Countries & Territories)',
    website: 'https://www.chevening.org/',
    accessMethod: 'rss_feed' as const,
    feedOrEndpoint: 'https://www.chevening.org/feed/',
    automatedAccess: 'Public RSS endpoint exists (HTTP 200) but currently returns 0 items; no open developer API.',
    authRequired: false,
    updateFrequency: 'Annual application cycle',
    limitations: 'Program deadlines and country-specific eligibility require manual curation from chevening.org/apply/.',
  },
  {
    id: 'fulbright',
    name: 'Fulbright Program (U.S. Department of State)',
    countryOrRegion: 'United States & 160+ Partner Countries',
    website: 'https://fulbrightscholars.org/',
    accessMethod: 'rss_feed' as const,
    feedOrEndpoint: 'https://fulbrightscholars.org/rss.xml',
    automatedAccess: 'Permitted public RSS feed on fulbrightscholars.org; no open developer REST API.',
    authRequired: false,
    updateFrequency: 'Periodic grant updates',
    limitations: 'Recent RSS items can repeat identical program titles across cohort nodes; deduplication is required and foreign student cycles sit on country-specific commissions.',
  },
  {
    id: 'daad',
    name: 'DAAD (German Academic Exchange Service)',
    countryOrRegion: 'Germany (International Applicants)',
    website: 'https://www.funding-guide.de/',
    accessMethod: 'manual_only' as const,
    feedOrEndpoint: null,
    automatedAccess: 'No public API or official RSS feed for the scholarship database.',
    authRequired: false,
    updateFrequency: 'Annual / programme-specific',
    limitations: 'Database queries timed out from server probes; requires admin-curated official-source entry or formal institutional data agreement.',
  },
  {
    id: 'erasmus_mundus',
    name: 'Erasmus Mundus Joint Masters (European Union)',
    countryOrRegion: 'European Union & Partner Countries Worldwide',
    website: 'https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en',
    accessMethod: 'manual_only' as const,
    feedOrEndpoint: null,
    automatedAccess: 'No public developer API for the Erasmus Mundus Joint Masters Catalogue.',
    authRequired: false,
    updateFrequency: 'Annual catalogue & consortium cycles',
    limitations: 'Each joint master consortium runs its own application deadline and eligibility portal; EURAXESS RSS probe returned HTTP 404 with anti-bot protection.',
  },
  {
    id: 'grants_gov',
    name: 'Grants.gov (U.S. Federal Government)',
    countryOrRegion: 'United States (plus select international DOS programs)',
    website: 'https://www.grants.gov/',
    accessMethod: 'rest_api' as const,
    feedOrEndpoint: 'https://api.grants.gov/v1/api/search2',
    automatedAccess: 'Documented public REST JSON search endpoint; no API key required for public search.',
    authRequired: false,
    updateFrequency: 'Daily / real-time federal postings',
    limitations: 'Mixes institutional funding grants with student scholarship/fellowship support programs. Applicants must verify individual vs institutional eligibility on Grants.gov.',
  },
  {
    id: 'rhihub',
    name: 'Rural Health Information Hub (HRSA Resource)',
    countryOrRegion: 'United States (Health & Medical Students)',
    website: 'https://www.ruralhealthinfo.org/funding/types/scholarships',
    accessMethod: 'rss_feed' as const,
    feedOrEndpoint: 'https://www.ruralhealthinfo.org/rss/funding/types/scholarships.xml',
    automatedAccess: 'Permitted public categorized RSS feed.',
    authRequired: false,
    updateFrequency: 'Updated as awards open or close',
    limitations: 'Focused primarily on U.S. rural health, nursing, medicine, and allied health scholarships.',
  },
  {
    id: 'edutu',
    name: 'Edutu Opportunity API',
    countryOrRegion: 'Global Aggregator',
    website: 'https://backend.edutu.org/',
    accessMethod: 'rest_api' as const,
    feedOrEndpoint: 'https://backend.edutu.org/v1/opportunities?category=scholarship',
    automatedAccess: 'Authenticated REST API (HTTP 401 without API key).',
    authRequired: true,
    updateFrequency: 'Daily (per provider docs)',
    limitations: 'Awaiting server-side EDUTU_API_KEY configuration in Settings -> Secrets. Aggregator data should still be confirmed against official awarding portals.',
  },
  {
    id: 'scholarshipregion',
    name: 'ScholarshipRegion.com',
    countryOrRegion: 'Nigeria & International Aggregator',
    website: 'https://www.scholarshipregion.com/',
    accessMethod: 'wp_rest_json' as const,
    feedOrEndpoint: 'https://www.scholarshipregion.com/wp-json/wp/v2/posts',
    automatedAccess: 'Currently blocked by SiteGround anti-bot challenge (HTTP 202 sgcaptcha). EduSphere does not bypass CAPTCHAs.',
    authRequired: false,
    updateFrequency: 'Unavailable while challenged',
    limitations: 'Retained honestly in provider health telemetry; does not prevent healthy providers from serving listings.',
  },
];

const SCHOLARSHIP_REGION_BASE = 'https://www.scholarshipregion.com/wp-json/wp/v2';

export function decodeHtmlEntities(input: string): string {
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
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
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

export function stripHtmlToPlainText(html: string): string {
  const unwrapped = String(html || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeHtmlEntities(unwrapped.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function classifyScholarshipTier(
  title: string,
  summary: string,
  categories: string[]
): { tierCategory: LiveScholarshipTier; priorityOrder: number } {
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
  if (/\b(phd|doctoral|doctorate|d\.phil|postdoctoral|postdoc)\b/.test(haystack)) {
    return { tierCategory: 'PhD', priorityOrder: 5 };
  }
  return { tierCategory: 'Research & Other', priorityOrder: 6 };
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseUsSlashDateToIso(dateStr?: string): string | undefined {
  if (!dateStr || typeof dateStr !== 'string') return undefined;
  const match = dateStr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return undefined;
  const month = match[1].padStart(2, '0');
  const day = match[2].padStart(2, '0');
  return `${match[3]}-${month}-${day}`;
}

export function isDeadlineExpired(deadlineIso?: string, now: Date = new Date()): boolean {
  if (!deadlineIso) return false;
  const match = deadlineIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return false;
  const endOfDayUtc = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    23,
    59,
    59,
    999
  );
  return endOfDayUtc < now.getTime();
}

export function detectAntiBotChallenge(body: string): boolean {
  return /sgcaptcha|cf-challenge|__cf_chl_|just a moment\.\.\.|form\.antibot|class=["'][^"']*antibot/i.test(
    body.slice(0, 1500)
  );
}

export async function fetchWithTimeoutAndRetry(
  url: string,
  options: RequestInit & { timeoutMs?: number; maxRetries?: number; providerName: string }
): Promise<Response> {
  const { timeoutMs = 8500, maxRetries = 1, providerName, ...init } = options;

  let lastError: ScholarshipUpstreamError | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'User-Agent': 'EduSphere/1.0 (+https://edusphere.ng)',
          ...(init.headers || {}),
        },
      });
      if (resp.status >= 500 && attempt < maxRetries) {
        lastError = new ScholarshipUpstreamError(
          'UPSTREAM_HTTP_ERROR',
          `${providerName} returned HTTP ${resp.status}.`,
          true
        );
        continue;
      }
      return resp;
    } catch (err) {
      if (err instanceof ScholarshipUpstreamError) {
        lastError = err;
        if (!err.retryable || attempt >= maxRetries) throw err;
        continue;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = new ScholarshipUpstreamError(
          'UPSTREAM_TIMEOUT',
          `${providerName} request timed out after ${timeoutMs}ms.`,
          true
        );
      } else {
        lastError = new ScholarshipUpstreamError(
          'UPSTREAM_HTTP_ERROR',
          err instanceof Error ? err.message : `Unable to reach ${providerName}.`,
          true
        );
      }
      if (attempt >= maxRetries) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `Failed to reach ${providerName}.`);
}

function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match ? match[1] : '';
}

export function parseRssItems(xml: string, maxItems = 25): Array<{
  title: string;
  link: string;
  description: string;
  pubDate: string;
  categories: string[];
}> {
  if (!xml || detectAntiBotChallenge(xml)) {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_CHALLENGE',
      'Upstream RSS feed returned an anti-bot verification challenge.'
    );
  }
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const results = [];
  for (const itemXml of itemMatches.slice(0, maxItems)) {
    const title = stripHtmlToPlainText(extractXmlTag(itemXml, 'title'));
    const linkRaw = decodeHtmlEntities(extractXmlTag(itemXml, 'link')).trim();
    const description = stripHtmlToPlainText(extractXmlTag(itemXml, 'description')).slice(0, 320);
    const pubDateRaw = decodeHtmlEntities(extractXmlTag(itemXml, 'pubDate')).trim();
    const pubDateParsed = pubDateRaw ? Date.parse(pubDateRaw) : NaN;
    const pubDate = Number.isNaN(pubDateParsed)
      ? new Date().toISOString()
      : new Date(pubDateParsed).toISOString();

    const catMatches = [...itemXml.matchAll(/<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi)];
    const categories = catMatches
      .map((m) => stripHtmlToPlainText(m[1]))
      .filter(Boolean)
      .slice(0, 5);

    if (!title || !isSafeHttpUrl(linkRaw)) continue;
    results.push({ title, link: linkRaw, description, pubDate, categories });
  }
  return results;
}

async function loadFromGrantsGov(): Promise<LiveScholarshipPost[]> {
  const resp = await fetchWithTimeoutAndRetry('https://api.grants.gov/v1/api/search2', {
    providerName: 'Grants.gov API',
    method: 'POST',
    timeoutMs: 9000,
    maxRetries: 1,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      rows: 20,
      oppStatuses: 'posted',
      keyword: 'scholarship fellowship',
    }),
  });

  const rawText = await resp.text();
  if (detectAntiBotChallenge(rawText)) {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_CHALLENGE',
      `Grants.gov API returned an anti-bot challenge (HTTP ${resp.status}).`
    );
  }
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `Grants.gov API returned HTTP ${resp.status}.`);
  }

  let json: any;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new ScholarshipUpstreamError('UPSTREAM_PARSE_ERROR', 'Grants.gov API returned malformed JSON.');
  }

  const hits = Array.isArray(json?.data?.oppHits) ? json.data.oppHits : [];
  const now = new Date();
  const items: LiveScholarshipPost[] = [];

  for (const hit of hits) {
    const id = String(hit?.id || '').trim();
    const title = stripHtmlToPlainText(String(hit?.title || ''));
    if (!id || !title) continue;

    const closeDate = parseUsSlashDateToIso(hit?.closeDate);
    if (isDeadlineExpired(closeDate, now)) continue;

    const openDate = parseUsSlashDateToIso(hit?.openDate);
    const agency = stripHtmlToPlainText(String(hit?.agency || hit?.agencyCode || 'U.S. Federal Agency'));
    const oppNum = stripHtmlToPlainText(String(hit?.number || ''));
    const summary = `Official U.S. Federal posting (${oppNum || id}) from ${agency}. Verify applicant vs institutional eligibility directly on Grants.gov before applying.`;
    const link = `https://www.grants.gov/search-results-detail/${encodeURIComponent(id)}`;
    const isInternational = /mission to|global|international|overseas|exchange/i.test(`${title} ${agency}`);
    const fundingType: ScholarshipFundingType = /fellowship/i.test(title)
      ? 'fellowship'
      : /scholarship/i.test(title)
      ? 'grant'
      : 'grant';
    const { tierCategory, priorityOrder } = classifyScholarshipTier(title, summary, ['Grants.gov', agency]);

    items.push({
      id: `grants-gov-${id}`,
      providerId: 'grants_gov',
      title,
      summary,
      link,
      sourceUrl: link,
      officialApplicationUrl: link,
      publishedAt: openDate ? `${openDate}T00:00:00.000Z` : now.toISOString(),
      opensAt: openDate,
      deadline: closeDate,
      categories: ['Grants.gov', agency, ...(isInternational ? ['International'] : ['United States'])].slice(0, 5),
      tierCategory,
      priorityOrder,
      sourceName: 'Grants.gov (U.S. Federal API)',
      countryOfOrigin: 'United States',
      eligibleCountries: isInternational ? ['International / Country-Specific'] : ['United States'],
      studyDestination: isInternational ? ['International / Multiple Countries'] : ['United States'],
      fundingType,
      isFullyFunded: false,
      recordType: 'opportunity',
      isVerified: true,
    });
  }

  return items;
}

async function loadFromRhiHubRss(): Promise<LiveScholarshipPost[]> {
  const resp = await fetchWithTimeoutAndRetry(
    'https://www.ruralhealthinfo.org/rss/funding/types/scholarships.xml',
    {
      providerName: 'Rural Health Information Hub',
      timeoutMs: 8500,
      maxRetries: 1,
      headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
    }
  );
  const xml = await resp.text();
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `RHIhub RSS returned HTTP ${resp.status}.`);
  }
  const entries = parseRssItems(xml, 20);
  return entries.map((entry, idx) => {
    const { tierCategory, priorityOrder } = classifyScholarshipTier(entry.title, entry.description, [
      'Health',
      'Scholarships',
      ...entry.categories,
    ]);
    return {
      id: `rhihub-${idx}-${encodeURIComponent(entry.link.split('/').pop() || String(idx))}`,
      providerId: 'rhihub_scholarships',
      title: entry.title,
      summary: entry.description,
      link: entry.link,
      sourceUrl: entry.link,
      officialApplicationUrl: entry.link,
      publishedAt: entry.pubDate,
      categories: ['Health & Medicine', 'Scholarships', ...entry.categories].slice(0, 5),
      tierCategory,
      priorityOrder,
      sourceName: 'Rural Health Information Hub (HRSA)',
      countryOfOrigin: 'United States',
      eligibleCountries: ['United States'],
      studyDestination: ['United States'],
      fundingType: 'partial',
      isFullyFunded: false,
      recordType: 'opportunity',
      isVerified: true,
    };
  });
}

async function loadFromCscUkRss(): Promise<LiveScholarshipPost[]> {
  const resp = await fetchWithTimeoutAndRetry('https://cscuk.fcdo.gov.uk/feed/', {
    providerName: 'Commonwealth Scholarship Commission (UK)',
    timeoutMs: 8500,
    maxRetries: 1,
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
  });
  const xml = await resp.text();
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `CSC UK RSS returned HTTP ${resp.status}.`);
  }
  const entries = parseRssItems(xml, 10);
  return entries.map((entry, idx) => ({
    id: `cscuk-${idx}-${normalizeTitleKey(entry.title).slice(0, 20).replace(/\s+/g, '-')}`,
    providerId: 'cscuk_official',
    title: entry.title,
    summary: entry.description,
    link: entry.link,
    sourceUrl: entry.link,
    officialApplicationUrl: 'https://cscuk.fcdo.gov.uk/scholarships/',
    publishedAt: entry.pubDate,
    categories: ['Official Announcement', 'Commonwealth', ...entry.categories].slice(0, 5),
    tierCategory: 'Masters',
    priorityOrder: 4,
    sourceName: 'Commonwealth Scholarship Commission (UK)',
    countryOfOrigin: 'United Kingdom',
    eligibleCountries: ['Commonwealth Countries', 'Nigeria'],
    studyDestination: ['United Kingdom'],
    fundingType: 'full',
    isFullyFunded: true,
    recordType: 'announcement',
    isVerified: true,
  }));
}

async function loadFromFulbrightRss(): Promise<LiveScholarshipPost[]> {
  const resp = await fetchWithTimeoutAndRetry('https://fulbrightscholars.org/rss.xml', {
    providerName: 'Fulbright Scholar Program',
    timeoutMs: 8500,
    maxRetries: 1,
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
  });
  const xml = await resp.text();
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `Fulbright RSS returned HTTP ${resp.status}.`);
  }
  const entries = parseRssItems(xml, 15);
  return entries.map((entry, idx) => ({
    id: `fulbright-${idx}-${normalizeTitleKey(entry.title).slice(0, 20).replace(/\s+/g, '-')}`,
    providerId: 'fulbright_scholars',
    title: entry.title,
    summary: entry.description || 'Official Fulbright Scholar Program grant announcement. Confirm cycle deadlines on fulbrightscholars.org.',
    link: entry.link,
    sourceUrl: entry.link,
    officialApplicationUrl: entry.link,
    publishedAt: entry.pubDate,
    categories: ['Fulbright', 'Fellowship', ...entry.categories].slice(0, 5),
    tierCategory: 'Research & Other',
    priorityOrder: 6,
    sourceName: 'Fulbright Scholar Program (Official RSS)',
    countryOfOrigin: 'United States',
    eligibleCountries: ['International / Country-Specific'],
    studyDestination: ['United States', 'Partner Countries'],
    fundingType: 'fellowship',
    isFullyFunded: false,
    recordType: 'opportunity',
    isVerified: true,
  }));
}

async function loadFromCheveningRss(): Promise<LiveScholarshipPost[]> {
  const resp = await fetchWithTimeoutAndRetry('https://www.chevening.org/feed/', {
    providerName: 'Chevening (UK Government)',
    timeoutMs: 8500,
    maxRetries: 1,
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
  });
  const xml = await resp.text();
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `Chevening RSS returned HTTP ${resp.status}.`);
  }
  const entries = parseRssItems(xml, 10);
  return entries.map((entry, idx) => ({
    id: `chevening-${idx}`,
    providerId: 'chevening_official',
    title: entry.title,
    summary: entry.description,
    link: entry.link,
    sourceUrl: entry.link,
    officialApplicationUrl: 'https://www.chevening.org/apply/',
    publishedAt: entry.pubDate,
    categories: ['Chevening', 'United Kingdom', ...entry.categories].slice(0, 5),
    tierCategory: 'Masters',
    priorityOrder: 4,
    sourceName: 'Chevening (UK Government)',
    countryOfOrigin: 'United Kingdom',
    eligibleCountries: ['All Eligible Countries', 'Nigeria'],
    studyDestination: ['United Kingdom'],
    fundingType: 'full',
    isFullyFunded: true,
    recordType: 'announcement',
    isVerified: true,
  }));
}

async function loadFromEdutuApi(): Promise<LiveScholarshipPost[]> {
  const apiKey = process.env.EDUTU_API_KEY?.trim();
  if (!apiKey) {
    throw new ScholarshipUpstreamError(
      'MISSING_CREDENTIALS',
      'EDUTU_API_KEY is not configured on the server.'
    );
  }
  const resp = await fetchWithTimeoutAndRetry(
    'https://backend.edutu.org/v1/opportunities?category=scholarship&limit=20',
    {
      providerName: 'Edutu Opportunity API',
      timeoutMs: 8500,
      maxRetries: 1,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'X-API-Key': apiKey,
        Accept: 'application/json',
      },
    }
  );
  const rawText = await resp.text();
  if (!resp.ok) {
    throw new ScholarshipUpstreamError('UPSTREAM_HTTP_ERROR', `Edutu API returned HTTP ${resp.status}.`);
  }
  let json: any;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new ScholarshipUpstreamError('UPSTREAM_PARSE_ERROR', 'Edutu API returned malformed JSON.');
  }
  const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json?.opportunities) ? json.opportunities : [];
  const now = new Date();
  return rows
    .filter((row: any) => row && typeof row.title === 'string' && isSafeHttpUrl(row.url || row.applicationUrl))
    .filter((row: any) => !isDeadlineExpired(row.deadline, now))
    .map((row: any, idx: number) => {
      const link = String(row.applicationUrl || row.url);
      const title = stripHtmlToPlainText(row.title);
      const summary = stripHtmlToPlainText(row.description || row.summary || '').slice(0, 320);
      const { tierCategory, priorityOrder } = classifyScholarshipTier(title, summary, ['Edutu']);
      return {
        id: `edutu-${String(row.id || idx)}`,
        providerId: 'edutu_api',
        title,
        summary,
        link,
        sourceUrl: link,
        officialApplicationUrl: link,
        publishedAt: String(row.publishedAt || row.createdAt || now.toISOString()),
        deadline: typeof row.deadline === 'string' ? row.deadline : undefined,
        categories: ['Global', 'Edutu API'],
        tierCategory,
        priorityOrder,
        sourceName: 'Edutu Opportunity API',
        countryOfOrigin: typeof row.country === 'string' ? row.country : 'International',
        eligibleCountries: Array.isArray(row.eligibleCountries) ? row.eligibleCountries : ['All Countries'],
        studyDestination: Array.isArray(row.studyDestination) ? row.studyDestination : ['International'],
        fundingType: 'unknown' as const,
        isFullyFunded: Boolean(row.fullyFunded),
        recordType: 'opportunity' as const,
        isVerified: false,
      };
    });
}

async function fetchWpPosts(url: string): Promise<any[]> {
  const resp = await fetchWithTimeoutAndRetry(url, {
    providerName: 'ScholarshipRegion.com',
    timeoutMs: 8500,
    maxRetries: 1,
    headers: { Accept: 'application/json' },
  });
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const rawText = await resp.text();

  if (detectAntiBotChallenge(rawText)) {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_CHALLENGE',
      `ScholarshipRegion.com returned an anti-bot verification challenge (HTTP ${resp.status}) instead of JSON data.`,
      false
    );
  }
  if (!resp.ok) {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_HTTP_ERROR',
      `ScholarshipRegion.com returned HTTP ${resp.status}.`
    );
  }
  if (!contentType.includes('json')) {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_PARSE_ERROR',
      `ScholarshipRegion.com returned unexpected content type "${contentType || 'unknown'}" (HTTP ${resp.status}).`
    );
  }
  try {
    const json = JSON.parse(rawText);
    return Array.isArray(json) ? json : [];
  } catch {
    throw new ScholarshipUpstreamError(
      'UPSTREAM_PARSE_ERROR',
      'ScholarshipRegion.com returned malformed JSON.'
    );
  }
}

async function loadFromScholarshipRegion(): Promise<LiveScholarshipPost[]> {
  const posts = await fetchWpPosts(`${SCHOLARSHIP_REGION_BASE}/posts?per_page=25&_embed`);
  return posts
    .map((post: any) => {
      const title = stripHtmlToPlainText(post?.title?.rendered || '');
      const link = isSafeHttpUrl(post?.link) ? String(post.link) : '';
      if (!title || !link) return null;
      const summary = stripHtmlToPlainText(post?.excerpt?.rendered || '').slice(0, 320);
      const { tierCategory, priorityOrder } = classifyScholarshipTier(title, summary, []);
      return {
        id: `sr-${post.id}`,
        providerId: 'scholarshipregion',
        title,
        summary,
        link,
        sourceUrl: link,
        publishedAt: String(post?.date || new Date().toISOString()),
        categories: ['Aggregator'],
        tierCategory,
        priorityOrder,
        sourceName: 'ScholarshipRegion.com',
        countryOfOrigin: 'Nigeria / International',
        eligibleCountries: ['Nigeria', 'International'],
        studyDestination: ['Multiple Countries'],
        fundingType: 'unknown' as const,
        recordType: 'opportunity' as const,
        isVerified: false,
      } as LiveScholarshipPost;
    })
    .filter((item): item is LiveScholarshipPost => item !== null);
}

export const DEFAULT_SCHOLARSHIP_PROVIDERS: ScholarshipProvider[] = [
  {
    id: 'grants_gov',
    name: 'Grants.gov (U.S. Federal API)',
    accessMethod: 'rest_api',
    coverage: 'United States & select international federal programs',
    recordType: 'opportunity',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromGrantsGov,
  },
  {
    id: 'rhihub_scholarships',
    name: 'Rural Health Information Hub (HRSA)',
    accessMethod: 'rss_feed',
    coverage: 'United States (Health & Medicine)',
    recordType: 'opportunity',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromRhiHubRss,
  },
  {
    id: 'fulbright_scholars',
    name: 'Fulbright Scholar Program',
    accessMethod: 'rss_feed',
    coverage: 'United States & 160+ partner countries',
    recordType: 'opportunity',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromFulbrightRss,
  },
  {
    id: 'cscuk_official',
    name: 'Commonwealth Scholarship Commission (UK)',
    accessMethod: 'rss_feed',
    coverage: 'United Kingdom & Commonwealth countries (news feed)',
    recordType: 'announcement',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromCscUkRss,
  },
  {
    id: 'chevening_official',
    name: 'Chevening (UK Government)',
    accessMethod: 'rss_feed',
    coverage: 'United Kingdom & 160+ countries',
    recordType: 'announcement',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromCheveningRss,
  },
  {
    id: 'edutu_api',
    name: 'Edutu Opportunity API',
    accessMethod: 'rest_api',
    coverage: 'Global scholarship aggregator',
    recordType: 'opportunity',
    requiresAuth: true,
    envVarName: 'EDUTU_API_KEY',
    enabled: true,
    configured: () => Boolean(process.env.EDUTU_API_KEY?.trim()),
    load: loadFromEdutuApi,
  },
  {
    id: 'scholarshipregion',
    name: 'ScholarshipRegion.com',
    accessMethod: 'wp_rest_json',
    coverage: 'Nigeria & international aggregator (currently anti-bot challenged)',
    recordType: 'opportunity',
    requiresAuth: false,
    enabled: true,
    configured: () => true,
    load: loadFromScholarshipRegion,
  },
];

export interface AggregatedScholarshipResult {
  items: LiveScholarshipPost[];
  providers: ScholarshipProviderHealth[];
  warnings: string[];
  duplicatesRemoved: number;
  expiredRemoved: number;
  checkedAt: string;
}

export async function aggregateScholarshipProviders(
  registry: ScholarshipProvider[] = DEFAULT_SCHOLARSHIP_PROVIDERS,
  now: Date = new Date()
): Promise<AggregatedScholarshipResult> {
  const checkedAt = now.toISOString();
  const providers: ScholarshipProviderHealth[] = [];
  const warnings: string[] = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const merged: LiveScholarshipPost[] = [];
  let duplicatesRemoved = 0;
  let expiredRemoved = 0;

  const activeProviders: ScholarshipProvider[] = [];

  for (const provider of registry) {
    if (!provider.enabled) {
      providers.push({
        id: provider.id,
        name: provider.name,
        status: 'disabled',
        accessMethod: provider.accessMethod,
        coverage: provider.coverage,
        recordType: provider.recordType,
        requiresAuth: provider.requiresAuth,
        errorCode: 'PROVIDER_DISABLED',
        error: 'Provider is currently disabled in server configuration.',
        itemCount: 0,
        checkedAt,
      });
      continue;
    }

    if (!provider.configured()) {
      providers.push({
        id: provider.id,
        name: provider.name,
        status: 'awaiting_configuration',
        accessMethod: provider.accessMethod,
        coverage: provider.coverage,
        recordType: provider.recordType,
        requiresAuth: provider.requiresAuth,
        errorCode: 'MISSING_CREDENTIALS',
        error: provider.envVarName
          ? `Awaiting server-side ${provider.envVarName} configuration.`
          : 'Provider requires additional server configuration.',
        itemCount: 0,
        checkedAt,
      });
      continue;
    }

    activeProviders.push(provider);
  }

  const settled = await Promise.allSettled(activeProviders.map((p) => p.load()));

  settled.forEach((result, idx) => {
    const provider = activeProviders[idx];
    if (result.status === 'fulfilled') {
      const items = Array.isArray(result.value) ? result.value : [];
      let keptForProvider = 0;

      for (const item of items) {
        if (!item?.title || !isSafeHttpUrl(item.link)) continue;
        if (isDeadlineExpired(item.deadline, now)) {
          expiredRemoved += 1;
          continue;
        }
        const urlKey = item.link.trim().replace(/\/+$/, '').toLowerCase();
        const titleKey = normalizeTitleKey(item.title);
        if (seenUrls.has(urlKey) || (titleKey && seenTitles.has(titleKey))) {
          duplicatesRemoved += 1;
          continue;
        }
        seenUrls.add(urlKey);
        if (titleKey) seenTitles.add(titleKey);
        merged.push(item);
        keptForProvider += 1;
      }

      const status: ScholarshipProviderHealthStatus =
        items.length === 0 ? 'degraded' : keptForProvider > 0 ? 'healthy' : 'degraded';
      providers.push({
        id: provider.id,
        name: provider.name,
        status,
        accessMethod: provider.accessMethod,
        coverage: provider.coverage,
        recordType: provider.recordType,
        requiresAuth: provider.requiresAuth,
        errorCode: items.length === 0 ? 'UPSTREAM_EMPTY' : undefined,
        error:
          items.length === 0
            ? `${provider.name} responded normally but returned zero items.`
            : undefined,
        itemCount: keptForProvider,
        checkedAt,
      });
      if (items.length === 0) {
        warnings.push(`${provider.name} returned 0 items.`);
      }
    } else {
      const err = result.reason;
      const code: ScholarshipProviderErrorCode =
        err instanceof ScholarshipUpstreamError ? err.code : 'UPSTREAM_HTTP_ERROR';
      const message =
        err instanceof Error ? err.message : `Unable to retrieve records from ${provider.name}.`;
      providers.push({
        id: provider.id,
        name: provider.name,
        status: 'failed',
        accessMethod: provider.accessMethod,
        coverage: provider.coverage,
        recordType: provider.recordType,
        requiresAuth: provider.requiresAuth,
        errorCode: code,
        error: message,
        itemCount: 0,
        checkedAt,
      });
      warnings.push(`${provider.name}: ${message}`);
    }
  });

  merged.sort((a, b) => {
    if (a.recordType !== b.recordType) {
      return a.recordType === 'opportunity' ? -1 : 1;
    }
    if (a.priorityOrder !== b.priorityOrder) return a.priorityOrder - b.priorityOrder;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  return {
    items: merged,
    providers,
    warnings,
    duplicatesRemoved,
    expiredRemoved,
    checkedAt,
  };
}

export interface ScholarshipValidationResult {
  ok: boolean;
  errors: string[];
  canPublishAsVerified: boolean;
  normalizedStatus: 'active' | 'upcoming' | 'expired' | 'archived';
  normalizedVerificationStatus: 'unverified' | 'pending_review' | 'verified' | 'rejected';
}

export function validateCuratedScholarshipSubmission(
  input: Partial<Scholarship>,
  actorRole: string,
  now: Date = new Date()
): ScholarshipValidationResult {
  const errors: string[] = [];
  const allowedCreators = new Set(['super_admin', 'verification_admin', 'editor']);
  const allowedApprovers = new Set(['super_admin', 'verification_admin']);

  if (!allowedCreators.has(actorRole)) {
    errors.push('Only authorised administrators or editors may submit curated scholarship records.');
  }
  if (!input.title?.trim()) errors.push('Scholarship title is required.');
  if (!input.providerName?.trim()) errors.push('Provider / awarding organisation is required.');
  if (!isSafeHttpUrl(input.applicationUrl)) {
    errors.push('A valid https:// or http:// official application URL is required.');
  }
  if (!isSafeHttpUrl(input.sourceUrl)) {
    errors.push('A valid official information source URL is required for auditability.');
  }

  const wantsVerified = input.verificationStatus === 'verified' || input.isVerified === true;
  if (wantsVerified && !allowedApprovers.has(actorRole)) {
    errors.push('Only Super Admins or Verification Admins may approve a scholarship as verified.');
  }
  if (wantsVerified && !input.lastVerifiedAt?.trim()) {
    errors.push('A recorded verification date (lastVerifiedAt) is required before marking verified.');
  }

  let normalizedStatus: 'active' | 'upcoming' | 'expired' | 'archived' = input.status || 'active';
  if (isDeadlineExpired(input.deadline, now)) {
    normalizedStatus = 'expired';
  } else if (input.opensAt && !Number.isNaN(Date.parse(input.opensAt)) && Date.parse(input.opensAt) > now.getTime()) {
    normalizedStatus = 'upcoming';
  }

  const canPublishAsVerified =
    errors.length === 0 && wantsVerified && allowedApprovers.has(actorRole) && Boolean(input.lastVerifiedAt?.trim());

  return {
    ok: errors.length === 0,
    errors,
    canPublishAsVerified,
    normalizedStatus,
    normalizedVerificationStatus: canPublishAsVerified
      ? 'verified'
      : input.verificationStatus === 'rejected'
      ? 'rejected'
      : 'pending_review',
  };
}
