import { eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.ownerEmployeeId, session.employeeId))
    .limit(1);

  if (!agent) return apiError('NOT_FOUND', 'No agent found for current employee');
  return apiOk({ agent });
}
