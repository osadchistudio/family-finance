import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME, MOBILE_API_TOKEN_HEADER_NAME, isLocalAuthBypassEnabled,
  isValidSessionToken, isValidMobileAppApiToken, trustedOrigin,
} from './auth';

async function hasWebSession() {
  return isLocalAuthBypassEnabled() || isValidSessionToken((await cookies()).get(AUTH_COOKIE_NAME)?.value);
}

export async function requirePageSession() {
  if (!await hasWebSession()) redirect('/login');
}

export async function checkAccess(scope: 'web' | 'receipt' = 'web') {
  const h = await headers();
  if (!trustedOrigin(h)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (await hasWebSession()) return null;
  if (scope === 'receipt') {
    const bearer = h.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (isValidMobileAppApiToken(h.get(MOBILE_API_TOKEN_HEADER_NAME) || bearer)) return null;
  }
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
