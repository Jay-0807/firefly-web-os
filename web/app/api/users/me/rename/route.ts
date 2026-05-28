import { NextRequest } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { user as userTable, employees, agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

/**
 * POST /api/users/me/rename — change my display name.
 *
 * The display name is denormalised across three tables (user.name from
 * Better Auth, employees.name for org views, agents.name as "Foo's Agent")
 * because each is hot-read in different places. We update all three in a
 * single transaction so they never drift, and rename the agent to
 * `${firstName}'s Agent` to match the convention from /api/org/save.
 *
 * Permission: any authenticated user can rename themselves. Admins use the
 * Members tab to rename others (different surface, see settings/members-tab).
 */
const Body = z.object({
  name: z.string().trim().min(1).max(120),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
  const newName = parsed.data.name;
  const firstName = newName.split(' ')[0] || newName;

  await db.transaction(async (tx) => {
    await tx.update(userTable).set({ name: newName }).where(eq(userTable.id, session.userId));
    await tx.update(employees).set({ name: newName }).where(eq(employees.userId, session.userId));
    // Rename only the auto-generated "X's Agent" so a user who has
    // customised their agent's name doesn't get clobbered.
    const myEmps = await tx.select({ id: employees.id }).from(employees).where(eq(employees.userId, session.userId));
    for (const e of myEmps) {
      const myAgents = await tx.select().from(agents).where(eq(agents.ownerEmployeeId, e.id));
      for (const a of myAgents) {
        if (/'s Agent$/.test(a.name)) {
          await tx.update(agents).set({ name: `${firstName}'s Agent` }).where(eq(agents.id, a.id));
        }
      }
    }
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'user.rename',
    resource: 'user',
    resourceId: session.userId,
    payload: { newName },
  });

  return apiOk({ name: newName });
}
