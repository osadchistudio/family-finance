import { NextRequest, NextResponse } from 'next/server';
import { checkAccess } from '@/lib/access';
import { getAuthUsername, isValidCredentials } from '@/lib/auth';
import { checkLoginRateLimit, registerFailedAttempt, getClientIp } from '@/lib/loginRateLimit';
import { prisma } from '@/lib/prisma';

export async function DELETE(request: NextRequest) {
  const denied = await checkAccess();
  if (denied) return denied;
  const ip = getClientIp(request);
  if (!checkLoginRateLimit(ip).allowed) return new NextResponse(null, { status: 429 });
  const body = await request.json().catch(() => null);
  if (typeof body?.password !== 'string' || !await isValidCredentials(getAuthUsername(), body.password)) {
    registerFailedAttempt(ip);
    return new NextResponse(null, { status: 403 });
  }
  await prisma.$transaction([
    prisma.transaction.deleteMany({}), prisma.fileUpload.deleteMany({}), prisma.account.deleteMany({}),
  ]);
  return NextResponse.json({ success: true });
}
