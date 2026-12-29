import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createAdminOtpChallenge,
  createAdminSession,
  hasValidAdminSession,
  isSafeAttachmentPath,
  readJsonBody,
  requireTrustedOrigin,
  setApiHeaders,
  verifyAdminOtpChallenge,
} from '../api/_security.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

const createMockRes = () => {
  const headers = {};
  return {
    statusCode: 200,
    body: '',
    headers,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk = '') {
      this.body = String(chunk);
    },
  };
};

test('admin session tokens use v2 nonce-bound HMAC and validate properly', () => {
  const secret = 'test-secret-with-plenty-of-entropy-123456';
  const session = createAdminSession(secret, 300);
  assert.match(session.token, /^v2\.\d+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

  const validReq = { headers: { cookie: `tb_admin=${session.token}` } };
  const wrongSecretReq = { headers: { cookie: `tb_admin=${session.token}` } };
  const tamperedReq = { headers: { cookie: `tb_admin=${session.token}x` } };

  assert.equal(hasValidAdminSession(validReq, secret), true);
  assert.equal(hasValidAdminSession(wrongSecretReq, 'wrong-secret'), false);
  assert.equal(hasValidAdminSession(tamperedReq, secret), false);
});

test('admin OTP challenge rejects replay once consumed', () => {
  const secret = 'otp-secret-with-plenty-of-entropy-123456';
  const challenge = createAdminOtpChallenge(secret, '482913');
  const req = { headers: { cookie: `tb_admin_otp=${challenge.token}` } };

  const first = verifyAdminOtpChallenge(req, secret, '482913');
  assert.equal(first.valid, true);

  const replay = verifyAdminOtpChallenge(req, secret, '482913');
  assert.equal(replay.valid, false);
});

test('requireTrustedOrigin rejects cross-site Sec-Fetch-Site and untrusted origins/referers', () => {
  const crossSiteRes = createMockRes();
  assert.equal(
    requireTrustedOrigin({ headers: { 'sec-fetch-site': 'cross-site' } }, crossSiteRes),
    false,
  );
  assert.equal(crossSiteRes.statusCode, 403);

  const badOriginRes = createMockRes();
  assert.equal(
    requireTrustedOrigin({ headers: { origin: 'https://evil.example' } }, badOriginRes),
    false,
  );
  assert.equal(badOriginRes.statusCode, 403);

  const badRefererRes = createMockRes();
  assert.equal(
    requireTrustedOrigin({ headers: { referer: 'https://evil.example/phish' } }, badRefererRes),
    false,
  );
  assert.equal(badRefererRes.statusCode, 403);

  const okRes = createMockRes();
  assert.equal(
    requireTrustedOrigin({ headers: { origin: 'https://tradingboy.in', 'sec-fetch-site': 'same-origin' } }, okRes),
    true,
  );
});

test('readJsonBody enforces application/json content type and plain object payloads', async () => {
  const formReq = { headers: { 'content-type': 'application/x-www-form-urlencoded' }, async *[Symbol.asyncIterator]() { yield Buffer.from('a=1'); } };
  await assert.rejects(() => readJsonBody(formReq), { status: 415 });

  const arrayReq = { headers: { 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from('[1,2]'); } };
  await assert.rejects(() => readJsonBody(arrayReq), { status: 400 });

  const validReq = { headers: { 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield Buffer.from('{"ok":true}'); } };
  assert.deepEqual(await readJsonBody(validReq), { ok: true });
});

test('attachment path validator blocks traversal and multi-segment paths', () => {
  assert.equal(isSafeAttachmentPath('123e4567-e89b-12d3-a456-426614174000-receipt.pdf'), true);
  assert.equal(isSafeAttachmentPath('../secret.txt'), false);
  assert.equal(isSafeAttachmentPath('123e4567-e89b-12d3-a456-426614174000-a/b.pdf'), false);
  assert.equal(isSafeAttachmentPath('arbitrary-key.pdf'), false);
});

test('API security headers include noindex and cross-origin protections', () => {
  const res = createMockRes();
  setApiHeaders(res);
  assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow, noarchive');
  assert.equal(res.headers['cross-origin-resource-policy'], 'same-origin');
  assert.equal(res.headers['x-permitted-cross-domain-policies'], 'none');
});

test('admin API disables fallback passcode when ADMIN_PASSCODE is configured and isolates session secret', () => {
  const adminApi = read('api/admin.js');
  assert.match(adminApi, /if \(adminPasscode\) return Boolean\(adminPasscode && safeEqual\(submittedPasscode, adminPasscode\)\)/);
  assert.match(adminApi, /createHmac\('sha256', serviceRoleKey\)\.update\('tb-admin-session-key-v1'\)/);
  assert.match(adminApi, /handleApiError\(res, error, `admin\.\$\{action \|\| 'unknown'\}`\)/);
  assert.doesNotMatch(adminApi, /json\(res, 500, \{ error: error\.message \}\)/);
});

test('frontend defers non-critical scripts, splits heavy components, and avoids immediate LCP promo hijack', () => {
  const index = read('index.html');
  const app = read('src/App.tsx');
  const css = read('src/index.css');
  const vercel = read('vercel.json');
  const robots = read('public/robots.txt');

  assert.match(index, /<link rel="preload" as="image" href="\/logo\.png" fetchpriority="high" \/>/);
  assert.match(index, /<script defer src="\/analytics\.js"><\/script>/);
  assert.match(app, /lazy\(\(\) => import\('\.\/components\/PositionCalculator'\)\)/);
  assert.match(app, /lazy\(\(\) => import\('\.\/components\/TestimonialCarousel'\)\)/);
  assert.match(app, /Promise\.allSettled\(\[/);
  assert.match(app, /aria-label="Open menu"/);
  assert.match(css, /content-visibility: auto/);
  assert.match(vercel, /"X-Robots-Tag", "value": "noindex, nofollow, noarchive"/);
  assert.match(robots, /Disallow: \/admin/);
});
