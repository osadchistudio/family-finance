import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, scryptSync, createHash } from 'node:crypto';
import { issueSession, isValidSessionToken, isValidCredentials, trustedOrigin, isValidMobileAppApiToken, isLocalAuthBypassEnabled } from '../src/lib/auth';

test('production verifies salted password and isolates sessions', async () => {
  Object.assign(process.env, {
    NODE_ENV: 'production', LOCAL_AUTH_BYPASS: 'true',
    AUTH_USERNAME: 'test@example.invalid', AUTH_COOKIE_TOKEN: randomBytes(36).toString('hex'),
    APP_BASE_URL: 'https://test.invalid',
  });
  const salt = randomBytes(16);
  const password = randomBytes(24).toString('base64url');
  const digest = createHash('sha256').update(password).digest('hex');
  const key = scryptSync(digest, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 67108864 });
  process.env.AUTH_PASSWORD_SCRYPT = salt.toString('hex') + ':' + key.toString('hex');
  assert.equal(await isValidCredentials('test@example.invalid', password), true);
  assert.equal(await isValidCredentials('test@example.invalid', 'invalid'), false);
  assert.equal(isLocalAuthBypassEnabled(), false);
  const login = issueSession(false);
  assert.notEqual(login, issueSession(false));
  assert.ok(isValidSessionToken(login));
  assert.ok(!isValidSessionToken(process.env.AUTH_COOKIE_TOKEN));
  assert.ok(!isValidSessionToken(login.slice(0, -2) + '..'));
  const now = Date.now;
  try {
    Date.now = () => now() + 13 * 3600 * 1000;
    assert.ok(!isValidSessionToken(login));
  } finally { Date.now = now; }
  delete process.env.AUTH_COOKIE_TOKEN;
  assert.ok(!isValidSessionToken(login));
  assert.throws(() => issueSession(false));
  assert.ok(!isValidMobileAppApiToken(undefined));
  assert.ok(trustedOrigin(new Headers({ origin: 'https://test.invalid' })));
  assert.ok(!trustedOrigin(new Headers({ origin: 'https://other.invalid' })));
  assert.ok(!trustedOrigin(new Headers({ 'sec-fetch-site': 'cross-site' })));
});
