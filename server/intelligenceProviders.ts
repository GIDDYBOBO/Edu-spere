import dns from 'node:dns/promises';
import net from 'node:net';
import { XMLParser } from 'fast-xml-parser';
import type { IntelligenceSource, RawFetchedArticle } from './intelligenceTypes.ts';

const USER_AGENT = 'EduSphereNigeria/1.0 (+https://edusphere.ng; EducationIntelligenceBot)';
const FETCH_TIMEOUT_MS = 9500;
const MAX_FEED_BYTES = 2 * 1024 * 1024; // 2MB hard cap against oversized XML/JSON payloads

function isPrivateOrBlockedIp(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(cleaned)) {
    const lower = cleaned.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    return false;
  }
  return true;
}

export async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// feed URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Restricted internal hostnames are not permitted.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Private or loopback IP addresses are not permitted.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      throw new Error('Unable to resolve external feed hostname.');
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        throw new Error('Resolved IP address belongs to a restricted private network.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) {
      throw err;
    }
    throw new Error(`DNS validation failed for ${host}: ${err instanceof Error ? err.message : 'unknown error'}`);
  }

  return parsed;
}

export async function safeFetchExternalText(
  rawUrl: string,
  acceptHeader: string
): Promise<{ status: number; contentType: string; text: string }> {
  const validated = await validateSafeExternalUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const resp = await fetch(validated.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: acceptHeader,
      },
    });

    // Guard redirect target host if redirected
    if (resp.url && resp.url !== validated.toString()) {
      await validateSafeExternalUrl(resp.url);
    }

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} (${resp.statusText || 'Error'})`);
    }

    const contentLengthHeader = resp.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_FEED_BYTES) {
      throw new Error('Remote feed payload exceeds 2MB safety limit.');
    }

    const buf = await resp.arrayBuffer();
    if (buf.byteLength > MAX_FEED_BYTES) {
      throw new Error('Remote feed payload exceeded 2MB safety limit.');
    }

    const text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    return {
      status: resp.status,
      contentType: resp.headers.get('content-type') || '',
      text,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${FETCH_TIMEOUT_MS}ms.`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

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

export function stripHtmlSummary(rawHtml: string, maxLen = 520): string {
  const cleaned = decodeHtmlEntities(
    String(rawHtml || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractTextField(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj['#text'] === 'string') return obj['#text'];
    if (typeof obj._ === 'string') return obj._;
    if (typeof obj['@_href'] === 'string') return obj['@_href'];
  }
  return '';
}

function parseIsoDateSafe(rawDate: unknown): string {
  const str = extractTextField(rawDate).trim();
  if (!str) return new Date().toISOString();
  const parsed = Date.parse(str);
  if (Number.isNaN(parsed)) return new Date().toISOString();
  return new Date(parsed).toISOString();
}

function resolveHttpImageUrl(candidate: unknown): string | null {
  const s = extractTextField(candidate).trim();
  if (!s) return null;
  if (s.startsWith('https://') || s.startsWith('http://')) {
    return s.slice(0, 750);
  }
  return null;
}

function extractImageFromRssItem(item: Record<string, any>, rawHtmlBlob: string): string | null {
  for (const field of [item['media:content'], item['media:thumbnail'], item.enclosure]) {
    for (const entry of asArray(field)) {
      if (entry && typeof entry === 'object') {
        const url = resolveHttpImageUrl(entry['@_url'] || entry.url);
        const type = String(entry['@_type'] || '');
        if (url && (!type || type.startsWith('image/') || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) {
          return url;
        }
      }
    }
  }
  const imgMatch = rawHtmlBlob.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch?.[1]) {
    return resolveHttpImageUrl(imgMatch[1]);
  }
  return null;
}

export function parseRssOrAtomXml(xmlText: string, source: IntelligenceSource): RawFetchedArticle[] {
  const head = (xmlText || '').slice(0, 2500);
  if (/sgcaptcha|cf-challenge|__cf_chl_|just a moment\.\.\./i.test(head)) {
    throw new Error(
      'Upstream returned an anti-bot verification challenge page instead of an RSS/Atom XML feed.'
    );
  }
  if (!xmlText || !/<(rss|feed|rdf:RDF)\b/i.test(head)) {
    throw new Error('Response is not a valid RSS 2.0, RDF, or Atom XML feed.');
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    parseTagValue: false,
    processEntities: true,
  });

  const parsed = parser.parse(xmlText) as Record<string, any>;
  const items: RawFetchedArticle[] = [];

  // RSS 2.0 or RDF
  const channel = parsed?.rss?.channel || parsed?.['rdf:RDF'];
  const rssEntries = channel ? asArray(channel.item || parsed?.['rdf:RDF']?.item) : [];
  const channelTitle = stripHtmlSummary(extractTextField(channel?.title) || source.name, 160);

  for (const entry of rssEntries.slice(0, 35)) {
    if (!entry || typeof entry !== 'object') continue;
    const title = stripHtmlSummary(extractTextField(entry.title), 360);
    const link = extractTextField(entry.link).trim();
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    const rawDesc =
      extractTextField(entry.description) ||
      extractTextField(entry['content:encoded']) ||
      extractTextField(entry.summary);
    const description = stripHtmlSummary(rawDesc || title, 480);
    const guid = extractTextField(entry.guid) || link;
    const published_at = parseIsoDateSafe(entry.pubDate || entry['dc:date'] || entry.updated);
    const image_url = extractImageFromRssItem(entry, rawDesc);
    const publisherOverride = stripHtmlSummary(extractTextField(entry.source), 160);

    items.push({
      title,
      description,
      article_url: link.slice(0, 780),
      image_url,
      published_at,
      source_name: publisherOverride || channelTitle || source.name,
      source_url: source.website_url,
      external_article_id: guid.slice(0, 380),
      country_hint: source.country,
    });
  }

  // Atom 1.0
  if (items.length === 0 && parsed?.feed) {
    const feed = parsed.feed;
    const feedTitle = stripHtmlSummary(extractTextField(feed.title) || source.name, 160);
    const entries = asArray(feed.entry);
    for (const entry of entries.slice(0, 35)) {
      if (!entry || typeof entry !== 'object') continue;
      const title = stripHtmlSummary(extractTextField(entry.title), 360);
      const links = asArray(entry.link);
      const altLink =
        links.find((l: any) => l?.['@_rel'] === 'alternate' && l?.['@_href']) ||
        links.find((l: any) => l?.['@_href']) ||
        links[0];
      const href = extractTextField(altLink).trim();
      if (!title || !href || !/^https?:\/\//i.test(href)) continue;

      const rawDesc = extractTextField(entry.summary) || extractTextField(entry.content);
      const description = stripHtmlSummary(rawDesc || title, 480);
      const id = extractTextField(entry.id) || href;
      const published_at = parseIsoDateSafe(entry.published || entry.updated);
      const image_url = extractImageFromRssItem(entry, rawDesc);

      items.push({
        title,
        description,
        article_url: href.slice(0, 780),
        image_url,
        published_at,
        source_name: feedTitle || source.name,
        source_url: source.website_url,
        external_article_id: id.slice(0, 380),
        country_hint: source.country,
      });
    }
  }

  return items;
}

export async function fetchRssOrAtomSource(source: IntelligenceSource): Promise<RawFetchedArticle[]> {
  if (!source.feed_url) {
    throw new Error(`No feed URL configured for ${source.name}.`);
  }
  const { text } = await safeFetchExternalText(
    source.feed_url,
    'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9'
  );
  return parseRssOrAtomXml(text, source);
}

// ------------------------------------------------------------
// CONFIGURABLE NEWS API PROVIDER ABSTRACTION
// ------------------------------------------------------------

export interface NewsApiProvider {
  key: 'gnews' | 'mediastack';
  displayName: string;
  isConfigured(): boolean;
  fetchEducationArticles(source: IntelligenceSource): Promise<RawFetchedArticle[]>;
}

// Free-plan safe state for GNews cooldown (avoids hammering daily quota on 429/403)
let gnewsCooldownUntil = 0;

function redactCredential(text: string, secret: string): string {
  let sanitized = text
    .replace(/([?&](?:apikey|access_key|api_key|token)=)[^&\s]+/gi, '$1[REDACTED]');
  if (secret) {
    sanitized = sanitized.split(secret).join('[REDACTED]');
  }
  return sanitized;
}

export const GNewsApiProvider: NewsApiProvider = {
  key: 'gnews',
  displayName: 'GNews API v4',
  isConfigured() {
    const key = (process.env.GNEWS_API_KEY || '').trim();
    return Boolean(key && key !== 'MY_GNEWS_API_KEY');
  },
  async fetchEducationArticles(source: IntelligenceSource): Promise<RawFetchedArticle[]> {
    const apiKey = (process.env.GNEWS_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_GNEWS_API_KEY') {
      throw new Error('GNEWS_API_KEY is not configured in server environment variables.');
    }

    if (Date.now() < gnewsCooldownUntil) {
      throw new Error('GNews API quota cooldown active to respect provider rate limits.');
    }

    const queries: Array<{ q: string; country?: string; countryHint: string }> =
      source.country === 'Nigeria'
        ? [
            {
              q: '(Nigeria OR Nigerian) AND (education OR university OR JAMB OR WAEC OR NECO OR NUC OR scholarship)',
              country: 'ng',
              countryHint: 'Nigeria',
            },
          ]
        : [
            {
              q: '(university OR scholarship OR "higher education" OR "educational technology") AND (admissions OR research OR students)',
              countryHint: 'International',
            },
          ];

    const collected: RawFetchedArticle[] = [];
    for (const querySpec of queries) {
      const url = new URL('https://gnews.io/api/v4/search');
      url.searchParams.set('q', querySpec.q);
      url.searchParams.set('lang', 'en');
      if (querySpec.country) {
        url.searchParams.set('country', querySpec.country);
      }
      // Respect free plan max=10 per request
      url.searchParams.set('max', '10');
      url.searchParams.set('apikey', apiKey);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const resp = await fetch(url.toString(), {
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
          },
        });

        if (resp.status === 429 || resp.status === 403) {
          gnewsCooldownUntil = Date.now() + 60 * 60 * 1000; // 1 hour backoff
          throw new Error(`GNews API rate limit or plan restriction (${resp.status}). Cooldown engaged.`);
        }
        if (resp.status === 401) {
          throw new Error('GNews API authentication failed (401). Verify GNEWS_API_KEY in server secrets.');
        }
        if (!resp.ok) {
          throw new Error(`GNews API HTTP ${resp.status}`);
        }

        const data = (await resp.json()) as {
          articles?: Array<{
            id?: string;
            title?: string;
            description?: string;
            url?: string;
            image?: string;
            publishedAt?: string;
            source?: { name?: string; url?: string };
          }>;
        };

        for (const a of data.articles || []) {
          const title = stripHtmlSummary(a.title || '', 360);
          const link = (a.url || '').trim();
          if (!title || !link || !/^https?:\/\//i.test(link)) continue;

          collected.push({
            title,
            description: stripHtmlSummary(a.description || title, 480),
            article_url: link.slice(0, 780),
            image_url: resolveHttpImageUrl(a.image),
            published_at: parseIsoDateSafe(a.publishedAt),
            source_name: stripHtmlSummary(a.source?.name || 'GNews Publisher', 160),
            source_url: resolveHttpImageUrl(a.source?.url) || source.website_url,
            external_article_id: (a.id || link).slice(0, 380),
            country_hint: querySpec.countryHint,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(redactCredential(msg, apiKey));
      } finally {
        clearTimeout(timeout);
      }
    }

    return collected;
  },
};

// Cooldown guard for Mediastack to avoid exhausting quota on 429/403 responses
let mediastackCooldownUntil = 0;

export const MEDIASTACK_API_ENDPOINT = 'https://api.mediastack.com/v1/news';

export const MediastackApiProvider: NewsApiProvider = {
  key: 'mediastack',
  displayName: 'Mediastack API (Pluggable Adapter)',
  isConfigured() {
    const key = (process.env.MEDIASTACK_API_KEY || '').trim();
    return Boolean(key && key !== 'MY_MEDIASTACK_API_KEY');
  },
  async fetchEducationArticles(source: IntelligenceSource): Promise<RawFetchedArticle[]> {
    const apiKey = (process.env.MEDIASTACK_API_KEY || '').trim();
    if (!apiKey || apiKey === 'MY_MEDIASTACK_API_KEY') {
      throw new Error('MEDIASTACK_API_KEY is not configured in server environment variables.');
    }

    if (Date.now() < mediastackCooldownUntil) {
      throw new Error('Mediastack API quota cooldown active to respect provider rate limits.');
    }

    // Always use HTTPS so API credentials are encrypted in transit.
    const url = new URL(MEDIASTACK_API_ENDPOINT);
    url.searchParams.set('access_key', apiKey);
    url.searchParams.set('languages', 'en');
    url.searchParams.set(
      'keywords',
      source.country === 'Nigeria'
        ? 'education,university,scholarship,JAMB,WAEC'
        : 'education,university,scholarship,higher education,research'
    );
    url.searchParams.set('limit', '10');
    if (source.country === 'Nigeria') {
      url.searchParams.set('countries', 'ng');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const resp = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      if (resp.status === 429 || resp.status === 403) {
        mediastackCooldownUntil = Date.now() + 60 * 60 * 1000;
        throw new Error(`Mediastack API rate limit or plan restriction (${resp.status}). Cooldown engaged.`);
      }
      if (resp.status === 401) {
        throw new Error('Mediastack API authentication failed (401). Verify MEDIASTACK_API_KEY in server secrets.');
      }
      if (!resp.ok) {
        throw new Error(`Mediastack API HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        error?: { code?: string; message?: string };
        data?: Array<{
          title?: string;
          description?: string;
          url?: string;
          image?: string;
          published_at?: string;
          source?: string;
          country?: string;
        }>;
      };
      if (json.error) {
        const code = String(json.error.code || 'api_error');
        if (/rate_limit|usage_limit|https_access_restricted/i.test(code)) {
          mediastackCooldownUntil = Date.now() + 60 * 60 * 1000;
        }
        throw new Error(
          redactCredential(
            `Mediastack API error (${code}): ${json.error.message || 'Unknown error'}`,
            apiKey
          )
        );
      }
      return (json.data || [])
        .filter((item) => item.title && item.url && /^https?:\/\//i.test(item.url))
        .map((item) => ({
          title: stripHtmlSummary(item.title || '', 360),
          description: stripHtmlSummary(item.description || item.title || '', 480),
          article_url: String(item.url).slice(0, 780),
          image_url: resolveHttpImageUrl(item.image),
          published_at: parseIsoDateSafe(item.published_at),
          source_name: stripHtmlSummary(item.source || 'Mediastack Publisher', 160),
          source_url: source.website_url,
          external_article_id: String(item.url).slice(0, 380),
          country_hint: item.country === 'ng' ? 'Nigeria' : source.country,
        }));
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Mediastack API request timed out after ${FETCH_TIMEOUT_MS}ms.`);
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(redactCredential(msg, apiKey));
    } finally {
      clearTimeout(timeout);
    }
  },
};

export const NEWS_API_PROVIDERS: Record<'gnews' | 'mediastack', NewsApiProvider> = {
  gnews: GNewsApiProvider,
  mediastack: MediastackApiProvider,
};
