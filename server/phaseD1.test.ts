import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateScholarshipStatus } from '../src/utils/scholarshipStatus.ts';
import {
  isPlaceholderPhoneNumber,
  getInstitutionPhoneDisplay,
} from '../src/utils/contactVerification.ts';
import {
  MEDIASTACK_API_ENDPOINT,
  parseRssOrAtomXml,
} from './intelligenceProviders.ts';
import { classifyArticleDeterministic } from './intelligenceClassifier.ts';
import type { IntelligenceSource } from './intelligenceTypes.ts';

const NOW = new Date('2026-12-29T12:00:00Z');

test('scholarship status marks past-deadline items as expired and suppresses verified badge', () => {
  const res = evaluateScholarshipStatus(
    {
      deadline: '2026-06-30',
      isVerified: true,
      lastVerifiedAt: '2026-03-01',
    },
    NOW
  );
  assert.equal(res.status, 'expired');
  assert.equal(res.isExpired, true);
  assert.equal(res.isActiveOrUpcoming, false);
  assert.equal(res.canShowVerifiedBadge, false);
});

test('scholarship status distinguishes active, upcoming, archived, and unverified records', () => {
  const activeVerified = evaluateScholarshipStatus(
    { deadline: '2027-03-31', isVerified: true, lastVerifiedAt: '2026-12-29' },
    NOW
  );
  assert.equal(activeVerified.status, 'active');
  assert.equal(activeVerified.canShowVerifiedBadge, true);

  const activeNoDate = evaluateScholarshipStatus(
    { deadline: '2027-03-31', isVerified: true },
    NOW
  );
  assert.equal(activeNoDate.status, 'active');
  assert.equal(activeNoDate.canShowVerifiedBadge, false);

  const upcoming = evaluateScholarshipStatus(
    { opensAt: '2027-02-01', deadline: '2027-05-01', isVerified: false },
    NOW
  );
  assert.equal(upcoming.status, 'upcoming');
  assert.equal(upcoming.isActiveOrUpcoming, true);
  assert.equal(upcoming.canShowVerifiedBadge, false);

  const archived = evaluateScholarshipStatus(
    { deadline: '2027-05-01', status: 'archived', isVerified: true, lastVerifiedAt: '2026-12-29' },
    NOW
  );
  assert.equal(archived.status, 'archived');
  assert.equal(archived.isExpired, true);
  assert.equal(archived.canShowVerifiedBadge, false);
});

test('contact verification detects and withholds sequential and founding-year placeholder phone numbers', () => {
  assert.equal(isPlaceholderPhoneNumber('+234 803 123 4001'), true);
  assert.equal(isPlaceholderPhoneNumber('+234 803 123 5010'), true);
  assert.equal(isPlaceholderPhoneNumber('+234 803 123 9003'), true);
  assert.equal(isPlaceholderPhoneNumber('+234 803 400 1948'), true);
  assert.equal(isPlaceholderPhoneNumber('+234 803 400 2002'), true);
  assert.equal(isPlaceholderPhoneNumber('+234 1 280 2439'), false);

  const withheld = getInstitutionPhoneDisplay({
    phone: '+234 803 123 4001',
    contactVerification: { phone: 'placeholder', email: 'unverified' },
  });
  assert.equal(withheld.value, null);
  assert.equal(withheld.state, 'placeholder');

  const unverifiedReal = getInstitutionPhoneDisplay({
    phone: '+234 1 280 2439',
  });
  assert.equal(unverifiedReal.value, '+234 1 280 2439');
  assert.equal(unverifiedReal.state, 'unverified');
});

test('Mediastack endpoint strictly uses HTTPS', () => {
  assert.equal(MEDIASTACK_API_ENDPOINT.startsWith('https://'), true);
  assert.equal(MEDIASTACK_API_ENDPOINT.startsWith('http://'), false);
});

test('RSS parser reports explicit anti-bot challenge error for sgcaptcha HTML pages', () => {
  const mockSource: IntelligenceSource = {
    id: 'src-scholarshipregion',
    name: 'ScholarshipRegion',
    source_kind: 'media',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.scholarshipregion.com/',
    feed_url: 'https://www.scholarshipregion.com/feed/',
    country: 'Nigeria',
    default_category: 'Scholarships and Grants',
    education_level: 'University',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note: '',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  };
  assert.throws(
    () =>
      parseRssOrAtomXml(
        '<html><head><meta http-equiv="refresh" content="0;/.well-known/sgcaptcha/?r=%2Ffeed%2F"></head></html>',
        mockSource
      ),
    /anti-bot verification challenge/i
  );
});

test('classifier accepts international and Nigerian education stories while rejecting unrelated news', () => {
  const intlSource: IntelligenceSource = {
    id: 'src-bbc-edu',
    name: 'BBC News — Education',
    source_kind: 'international',
    integration_type: 'rss',
    provider_key: null,
    website_url: 'https://www.bbc.co.uk/news/education',
    feed_url: 'https://feeds.bbci.co.uk/news/education/rss.xml',
    country: 'International',
    default_category: 'International Education News',
    education_level: 'International',
    is_official_source: false,
    verified_origin: true,
    enabled: true,
    status_note: '',
    health_status: 'healthy',
    last_checked_at: null,
    last_success_at: null,
    last_error: null,
    articles_imported_count: 0,
    consecutive_failures: 0,
  };

  const eduSamples = [
    {
      title: "Special educational needs reform rollout 'patchy', minister says",
      description: 'Schools await guidance on special educational needs reforms.',
    },
    {
      title: "Ofsted chief says it must inspect schools 'without fear or favour'",
      description: 'Annual school inspection report reviews pupil attendance and standards.',
    },
    {
      title: 'Is China at the forefront of a whole new era in international education?',
      description: 'Global study abroad and university recruitment trends shift across Asia.',
    },
    {
      title: 'More than 12,000 assaults on school staff in five years',
      description: 'Unions call for stronger protections for teachers and school staff.',
    },
  ];
  for (const sample of eduSamples) {
    const out = classifyArticleDeterministic(
      {
        title: sample.title,
        description: sample.description,
        article_url: 'https://example.org/edu-story',
        image_url: null,
        published_at: '2026-12-20T00:00:00Z',
        source_name: intlSource.name,
        source_url: intlSource.website_url,
        external_article_id: sample.title,
        country_hint: 'International',
      },
      intlSource
    );
    assert.notEqual(
      out.publication_status,
      'rejected',
      `Expected education story NOT to be rejected: ${sample.title}`
    );
  }

  const nonEduSamples = [
    {
      title: 'Imo plane crash: ADC mourns victims, demands probe',
      description: 'Aviation officials investigate incident near Owerri.',
    },
    {
      title: 'Fire destroys eight shops in Gombe market',
      description: 'Traders count losses after overnight market blaze.',
    },
    {
      title: 'Back to Nollywood: Desmond Elliot promotes new comedy film',
      description: 'Actor releases trailer ahead of cinema premiere.',
    },
    {
      title: 'Lagos APC decries destruction of campaign materials',
      description: 'Party leaders speak ahead of 2027 elections.',
    },
    {
      title: 'Super Eagles confirm friendly ahead of AFCON qualifiers',
      description: 'Football squad opens training camp.',
    },
  ];
  for (const sample of nonEduSamples) {
    const out = classifyArticleDeterministic(
      {
        title: sample.title,
        description: sample.description,
        article_url: 'https://example.org/non-edu-story',
        image_url: null,
        published_at: '2026-12-20T00:00:00Z',
        source_name: 'Punch Nigeria',
        source_url: 'https://punchng.com/',
        external_article_id: sample.title,
        country_hint: 'Nigeria',
      },
      { ...intlSource, id: 'src-punch-edu', source_kind: 'media', country: 'Nigeria' }
    );
    assert.equal(
      out.publication_status,
      'rejected',
      `Expected non-education story to stay rejected: ${sample.title}`
    );
  }
});
