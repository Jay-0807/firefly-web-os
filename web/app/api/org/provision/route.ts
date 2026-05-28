import { NextRequest } from 'next/server';
import { z } from 'zod';
import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth/server';
import { db } from '@/lib/db/client';
import { organizations, employees } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const Body = z.object({
  orgName: z.string().min(1).max(80),
  userName: z.string().min(1).max(80),
});

function slugify(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `org-${Date.now().toString(36)}`;
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return apiError('UNAUTHENTICATED', 'Sign in required');

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const { orgName, userName } = parsed.data;

  const existing = await db.select().from(employees).where(eq(employees.userId, session.user.id)).limit(1);
  if (existing.length > 0) return apiError('CONFLICT_STATE', 'Workspace already exists for this user');

  const result = await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(organizations)
      .values({ name: orgName, slug: `${slugify(orgName)}-${Date.now().toString(36)}` })
      .returning();

    const [emp] = await tx
      .insert(employees)
      .values({
        userId: session.user.id,
        orgId: org.id,
        name: userName,
        email: session.user.email,
        role: 'owner',
        title: 'Founder',
      })
      .returning();

    return { org, emp };
  });

  await logAction({
    orgId: result.org.id,
    actorType: 'human',
    actorId: session.user.id,
    action: 'org.provision',
    resource: 'organization',
    resourceId: result.org.id,
    payload: { name: result.org.name },
  });

  return apiOk(result);
}
