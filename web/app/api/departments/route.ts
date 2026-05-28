import { NextRequest } from 'next/server';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { departments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const rows = await db
    .select()
    .from(departments)
    .where(eq(departments.orgId, session.orgId))
    .orderBy(asc(departments.name));
  return apiOk(rows);
}

const CreateBody = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can create departments');
  }
  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [row] = await db
    .insert(departments)
    .values({
      orgId: session.orgId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      parentId: parsed.data.parentId ?? null,
    })
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'department.create',
    resource: 'department',
    resourceId: row.id,
    payload: { name: row.name },
  });
  return apiOk(row);
}
