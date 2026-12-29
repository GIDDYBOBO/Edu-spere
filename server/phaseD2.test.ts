import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateScholarshipProviders,
  fetchWithTimeoutAndRetry,
  isSafeHttpUrl,
  parseRssItems,
  ScholarshipUpstreamError,
  validateCuratedScholarshipSubmission,
  type ScholarshipProvider,
} from './scholarshipProviders.ts';
import { evaluateScholarshipStatus } from '../src/utils/scholarshipStatus.ts';
import { GLOBAL_ADMISSION_SYSTEMS } from '../src/data/globalAdmissions.ts';
import type { LiveScholarshipPost } from '../src/types/index.ts';

function makePost(overrides: Partial<LiveScholarshipPost> = {}): LiveScholarshipPost {
  return {
    id: 'test-1',
    title: 'Sample Global Fellowship',
    summary: 'Valid fellowship summary',
    link: 'https://example.org/fellowship-1',
    publishedAt: '2026-12-01T00:00:00.000Z',
    categories: ['Fellowship'],
    tierCategory: 'Masters',
    priorityOrder: 4,
    sourceName: 'Test Provider',
    countryOfOrigin: 'United Kingdom',
    eligibleCountries: ['Nigeria', 'Ghana'],
    studyDestination: ['United Kingdom'],
    fundingType: 'full',
    isFullyFunded: true,
    recordType: 'opportunity',
    ...overrides,
  };
}

test('aggregateScholarshipProviders isolates provider failures and reports all 5 health states', async () => {
  const fixedNow = new Date('2026-12-29T12:00:00.000Z');
  const registry: ScholarshipProvider[] = [
    {
      id: 'healthy-one',
      name: 'Healthy Provider',
      accessMethod: 'rest_api',
      coverage: 'Global',
      recordType: 'opportunity',
      requiresAuth: false,
      enabled: true,
      configured: () => true,
      load: async () => [makePost({ id: 'h1', link: 'https://example.org/h1', title: 'Healthy Award' })],
    },
    {
      id: 'failed-one',
      name: 'Challenged Provider',
      accessMethod: 'wp_rest_json',
      coverage: 'Global',
      recordType: 'opportunity',
      requiresAuth: false,
      enabled: true,
      configured: () => true,
      load: async () => {
        throw new ScholarshipUpstreamError('UPSTREAM_CHALLENGE', 'Blocked by sgcaptcha', false);
      },
    },
    {
      id: 'degraded-one',
      name: 'Empty Provider',
      accessMethod: 'rss_feed',
      coverage: 'UK',
      recordType: 'announcement',
      requiresAuth: false,
      enabled: true,
      configured: () => true,
      load: async () => [],
    },
    {
      id: 'disabled-one',
      name: 'Disabled Provider',
      accessMethod: 'rest_api',
      coverage: 'EU',
      recordType: 'opportunity',
      requiresAuth: false,
      enabled: false,
      configured: () => true,
      load: async () => [],
    },
    {
      id: 'awaiting-one',
      name: 'Keyed API Provider',
      accessMethod: 'rest_api',
      coverage: 'Global',
      recordType: 'opportunity',
      requiresAuth: true,
      envVarName: 'TEST_SCHOLARSHIP_KEY',
      enabled: true,
      configured: () => false,
      load: async () => [],
    },
  ];

  const result = await aggregateScholarshipProviders(registry, fixedNow);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'h1');

  const statusById = Object.fromEntries(result.providers.map((p) => [p.id, p.status]));
  assert.equal(statusById['healthy-one'], 'healthy');
  assert.equal(statusById['failed-one'], 'failed');
  assert.equal(statusById['degraded-one'], 'degraded');
  assert.equal(statusById['disabled-one'], 'disabled');
  assert.equal(statusById['awaiting-one'], 'awaiting_configuration');
  assert.ok(result.warnings.length >= 2);
});

test('aggregateScholarshipProviders filters expired items and deduplicates by URL and normalized title', async () => {
  const fixedNow = new Date('2026-12-29T12:00:00.000Z');
  const registry: ScholarshipProvider[] = [
    {
      id: 'p1',
      name: 'Provider 1',
      accessMethod: 'rss_feed',
      coverage: 'Global',
      recordType: 'opportunity',
      requiresAuth: false,
      enabled: true,
      configured: () => true,
      load: async () => [
        makePost({ id: '1', title: 'Global STEM Award', link: 'https://a.org/stem', deadline: '2027-05-01' }),
        makePost({ id: '2', title: 'Global   STEM Award!', link: 'https://b.org/stem-dup', deadline: '2027-05-01' }),
        makePost({ id: '3', title: 'Duplicate URL Entry', link: 'https://a.org/stem/', deadline: '2027-05-01' }),
        makePost({ id: '4', title: 'Expired 2025 Award', link: 'https://a.org/expired', deadline: '2025-10-01' }),
      ],
    },
  ];

  const result = await aggregateScholarshipProviders(registry, fixedNow);
  assert.equal(result.items.length, 1);
  assert.equal(result.duplicatesRemoved, 2);
  assert.equal(result.expiredRemoved, 1);
});

test('upcoming and active opportunity classification plus multi-country eligibility', () => {
  const now = new Date('2026-12-29T12:00:00.000Z');

  const upcoming = evaluateScholarshipStatus(
    { opensAt: '2027-02-01', deadline: '2027-05-01', isVerified: true, lastVerifiedAt: '2026-12-29' },
    now
  );
  assert.equal(upcoming.status, 'upcoming');
  assert.equal(upcoming.isActiveOrUpcoming, true);
  assert.equal(upcoming.canShowVerifiedBadge, true);

  const active = evaluateScholarshipStatus(
    { opensAt: '2026-11-01', deadline: '2027-03-01', isVerified: false },
    now
  );
  assert.equal(active.status, 'active');
  assert.equal(active.canShowVerifiedBadge, false);

  const expired = evaluateScholarshipStatus(
    { deadline: '2026-06-30', isVerified: true, lastVerifiedAt: '2026-03-01' },
    now
  );
  assert.equal(expired.status, 'expired');
  assert.equal(expired.isExpired, true);
  assert.equal(expired.canShowVerifiedBadge, false);

  const multiCountry = makePost({
    countryOfOrigin: 'United Kingdom',
    eligibleCountries: ['Nigeria', 'Kenya', 'India'],
    studyDestination: ['United Kingdom', 'Germany'],
  });
  assert.notDeepEqual(multiCountry.eligibleCountries, [multiCountry.countryOfOrigin]);
});

test('validateCuratedScholarshipSubmission enforces sourceUrl, verification date, and admin roles', () => {
  const now = new Date('2026-12-29T12:00:00.000Z');

  // Student blocked
  const studentAttempt = validateCuratedScholarshipSubmission(
    {
      title: 'Test',
      providerName: 'Org',
      applicationUrl: 'https://org.example/apply',
      sourceUrl: 'https://org.example/notice',
    },
    'student',
    now
  );
  assert.equal(studentAttempt.ok, false);

  // Missing source URL rejected
  const missingSource = validateCuratedScholarshipSubmission(
    {
      title: 'Test',
      providerName: 'Org',
      applicationUrl: 'https://org.example/apply',
      sourceUrl: '',
    },
    'super_admin',
    now
  );
  assert.equal(missingSource.ok, false);
  assert.ok(missingSource.errors.some((e) => /source URL/i.test(e)));

  // Unsafe URL scheme rejected
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('http://127.0.0.1:8080/internal'), false);
  assert.equal(isSafeHttpUrl('https://cscuk.fcdo.gov.uk/feed/'), true);

  // Editor cannot publish directly as verified
  const editorVerified = validateCuratedScholarshipSubmission(
    {
      title: 'Test',
      providerName: 'Org',
      applicationUrl: 'https://org.example/apply',
      sourceUrl: 'https://org.example/notice',
      isVerified: true,
      lastVerifiedAt: '2026-12-29',
    },
    'editor',
    now
  );
  assert.equal(editorVerified.ok, false);

  // Editor saving as pending_review succeeds
  const editorPending = validateCuratedScholarshipSubmission(
    {
      title: 'Test',
      providerName: 'Org',
      applicationUrl: 'https://org.example/apply',
      sourceUrl: 'https://org.example/notice',
    },
    'editor',
    now
  );
  assert.equal(editorPending.ok, true);
  assert.equal(editorPending.canPublishAsVerified, false);
  assert.equal(editorPending.normalizedVerificationStatus, 'pending_review');

  // Verification admin approving with sourceUrl + date succeeds; expired date auto-reclassifies
  const approverExpired = validateCuratedScholarshipSubmission(
    {
      title: 'Old Grant',
      providerName: 'Org',
      applicationUrl: 'https://org.example/apply',
      sourceUrl: 'https://org.example/notice',
      deadline: '2025-01-01',
      isVerified: true,
      lastVerifiedAt: '2026-12-29',
    },
    'verification_admin',
    now
  );
  assert.equal(approverExpired.ok, true);
  assert.equal(approverExpired.canPublishAsVerified, true);
  assert.equal(approverExpired.normalizedStatus, 'expired');
});

test('RSS parser detects anti-bot challenges and rejects unsafe links', () => {
  assert.throws(
    () => parseRssItems('<form class="antibot"><noscript>verify</noscript></form>'),
    (err: unknown) => err instanceof ScholarshipUpstreamError && err.code === 'UPSTREAM_CHALLENGE'
  );

  const xml = `
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[Safe Scholarship &amp; Grant]]></title>
        <link>https://example.org/grant</link>
        <description><![CDATA[<p>Details here</p>]]></description>
        <pubDate>Tue, 22 Dec 2026 12:00:00 +0000</pubDate>
      </item>
      <item>
        <title>Unsafe Link</title>
        <link>javascript:alert(1)</link>
        <description>Should be dropped</description>
      </item>
    </channel></rss>
  `;
  const items = parseRssItems(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Safe Scholarship & Grant');
});

test('fetchWithTimeoutAndRetry retries once on transient 503 and returns success', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('temp error', { status: 503 });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const resp = await fetchWithTimeoutAndRetry('https://example.org/api', {
      providerName: 'Mock API',
      maxRetries: 1,
      timeoutMs: 2000,
    });
    assert.equal(resp.status, 200);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('global admissions systems keep Nigeria primary and mark other countries reference_only', () => {
  const ng = GLOBAL_ADMISSION_SYSTEMS.find((s) => s.countryCode === 'NG');
  assert.ok(ng);
  assert.equal(ng.status, 'active_primary');
  assert.ok(ng.examBodies.some((b) => b.acronym === 'JAMB'));
  assert.ok(ng.examBodies.some((b) => b.acronym === 'WAEC'));
  assert.ok(ng.examBodies.some((b) => b.acronym === 'NECO'));
  assert.ok(ng.examBodies.some((b) => b.acronym === 'NABTEB'));

  for (const code of ['US', 'GB', 'IN', 'CN']) {
    const sys = GLOBAL_ADMISSION_SYSTEMS.find((s) => s.countryCode === code);
    assert.ok(sys, `Expected ${code} admission framework`);
    assert.equal(sys.status, 'reference_only');
  }
});
