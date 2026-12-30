import { checkAccess } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const denied = await checkAccess();
  if (denied) return denied;
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ dbState: 'up' });
  } catch {
    return Response.json({ dbState: 'down' }, { status: 503 });
  }
}
