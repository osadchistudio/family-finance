import { NextRequest, NextResponse } from 'next/server';
import {
  AuthConfigurationError,
  AUTH_COOKIE_NAME,
  issueSession,
  trustedOrigin,
  getSessionMaxAgeSeconds,
  isValidCredentials
} from '@/lib/auth';
import {
  checkLoginRateLimit,
  clearAttempts,
  getClientIp,
  registerFailedAttempt
} from '@/lib/loginRateLimit';

export async function POST(request: NextRequest) {
  try {
    if (!trustedOrigin(request.headers) || !request.headers.get('content-type')?.startsWith('application/json')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const body = await request.json();
    const username = String(body?.username || '');
    const password = String(body?.password || '');
    const rememberMe = Boolean(body?.rememberMe);
    const clientIp = getClientIp(request);

    const rateLimitCheck = checkLoginRateLimit(clientIp);
    if (!rateLimitCheck.allowed) {
      const response = NextResponse.json(
        {
          error: `נחסמת זמנית בגלל ניסיונות התחברות רבים. נסה שוב בעוד ${Math.ceil(rateLimitCheck.retryAfterSeconds / 60)} דקות.`,
        },
        { status: 429 }
      );
      response.headers.set('Retry-After', String(rateLimitCheck.retryAfterSeconds));
      return response;
    }

    const valid = await isValidCredentials(username, password);
    if (!valid) {
      const failedState = registerFailedAttempt(clientIp);

      if (failedState.blockedNow) {
        const response = NextResponse.json(
          {
            error: `נחסמת זמנית בגלל ניסיונות התחברות רבים. נסה שוב בעוד ${Math.ceil(failedState.retryAfterSeconds / 60)} דקות.`,
          },
          { status: 429 }
        );
        response.headers.set('Retry-After', String(failedState.retryAfterSeconds));
        return response;
      }

      return NextResponse.json(
        {
          error: `שם משתמש או סיסמה שגויים. נשארו ${failedState.remainingAttempts} ניסיונות.`,
        },
        { status: 401 }
      );
    }

    clearAttempts(clientIp);

    const response = NextResponse.json({ success: true });
    const cookieOptions = {
      name: AUTH_COOKIE_NAME,
      value: issueSession(rememberMe),
      httpOnly: true as const,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
    };

    if (rememberMe) {
      response.cookies.set({
        ...cookieOptions,
        maxAge: getSessionMaxAgeSeconds(),
      });
    } else {
      response.cookies.set(cookieOptions);
    }

    return response;
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      console.error('Authentication configuration error:', error.message);
      return NextResponse.json(
        { error: 'הכניסה אינה זמינה כרגע בגלל הגדרת שרת חסרה' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'בקשה לא תקינה' },
      { status: 400 }
    );
  }
}
