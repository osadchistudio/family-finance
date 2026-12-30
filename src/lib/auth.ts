import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
export const AUTH_COOKIE_NAME = 'ff_auth';
export const MOBILE_API_TOKEN_HEADER_NAME = 'x-mobile-api-token';
const SESSION_TTL_DAYS = 14;

export class AuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthConfigurationError';
  }
}

function getRequiredAuthValue(name: string): string {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith('replace-with-')) {
    throw new AuthConfigurationError(`${name} must be configured`);
  }
  return value;
}

export function isLocalAuthBypassEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }

  const value = process.env.LOCAL_AUTH_BYPASS?.trim().toLowerCase();
  return value === '1' || value === 'true' || value === 'yes' || value === 'on';
}

export function getAuthUsername(): string {
  return getRequiredAuthValue('AUTH_USERNAME').toLowerCase();
}

export function getAuthPasswordSha256(): string {
  const hash = getRequiredAuthValue('AUTH_PASSWORD_SHA256').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) {
    throw new AuthConfigurationError('AUTH_PASSWORD_SHA256 must be a SHA-256 hex digest');
  }
  return hash;
}

export function getAuthCookieToken(): string {
  const token = getRequiredAuthValue('AUTH_COOKIE_TOKEN');
  if (token.length < 32) {
    throw new AuthConfigurationError('AUTH_COOKIE_TOKEN must contain at least 32 characters');
  }
  return token;
}

export function getMobileAppApiToken(): string | null {
  const token = process.env.MOBILE_APP_API_TOKEN?.trim();
  return token ? token : null;
}

export function getSessionMaxAgeSeconds(): number {
  return SESSION_TTL_DAYS * 24 * 60 * 60;
}

export function equalSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function isValidCredentials(username: string, password: string): Promise<boolean> {
  if (!username || !password || password.length > 1024 || username.length > 320) return false;
  const digest = createHash('sha256').update(password).digest('hex');
  const verifier = process.env.AUTH_PASSWORD_SCRYPT?.trim();
  let valid: boolean;
  if (verifier) {
    if (!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(verifier)) throw new AuthConfigurationError('Invalid password verifier');
    const [salt, expected] = verifier.split(':');
    const derived = await new Promise<Buffer>((resolve, reject) => {
      scrypt(digest, Buffer.from(salt, 'hex'), 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (err, value) => err ? reject(err) : resolve(value));
    });
    valid = equalSecret(derived.toString('hex'), expected);
  } else {
    if (process.env.NODE_ENV === 'production') throw new AuthConfigurationError('Missing password verifier');
    valid = equalSecret(digest, getAuthPasswordSha256());
  }
  return equalSecret(username.trim().toLowerCase(), getAuthUsername()) && valid;
}

function sign(message: string): string {
  return createHmac('sha256', getAuthCookieToken()).update(message).digest('base64url');
}

export function issueSession(remember: boolean): string {
  const expiry = Math.floor(Date.now() / 1000) + (remember ? getSessionMaxAgeSeconds() : 12 * 3600);
  const message = 'v1.' + expiry + '.' + randomBytes(24).toString('base64url');
  return message + '.' + sign(message);
}

export function isValidSessionToken(token: string | undefined): boolean {
  if (!token || !/^v1[.]\d{10}[.][a-zA-Z0-9_-]{32}[.][a-zA-Z0-9_-]{43}$/.test(token)) return false;
  const [, expiry, , signature] = token.split('.');
  if (Number(expiry) <= Date.now() / 1000) return false;
  try { return equalSecret(signature, sign(token.slice(0, token.lastIndexOf('.')))); }
  catch { return false; }
}

export function isValidMobileAppApiToken(token: string | undefined): boolean {
  const expected = getMobileAppApiToken();
  return !!token && !!expected && expected.length >= 32 && equalSecret(token, expected);
}

export function trustedOrigin(headers: Pick<Headers, 'get'>): boolean {
  const origin = headers.get('origin');
  if (headers.get('sec-fetch-site') === 'cross-site') return false;
  if (!origin) return true;
  const base = process.env.APP_BASE_URL || (process.env.NODE_ENV === 'production' ? 'https://osadchi-systems.com' : null);
  try { return base ? origin === new URL(base).origin : new URL(origin).host === headers.get('host'); }
  catch { return false; }
}
