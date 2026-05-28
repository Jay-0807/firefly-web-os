import { NextRequest } from 'next/server';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { DEFAULT_AGENT_MODEL } from '@/lib/ai/gateway';

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const rows = await db
    .select()
    .from(employees)
    .where(eq(employees.orgId, session.orgId))
    .orderBy(desc(employees.createdAt));
  return apiOk(rows);
}

const CreateBody = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  title: z.string().max(120).optional(),
  role: z.enum(['owner', 'admin', 'manager', 'employee', 'auditor']).default('employee'),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can add members');
  }
  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const result = await db.transaction(async (tx) => {
    const [emp] = await tx
      .insert(employees)
      .values({
        orgId: session.orgId,
        name: parsed.data.name,
        email: parsed.data.email,
        title: parsed.data.title ?? null,
        role: parsed.data.role,
      })
      .returning();

    // Auto-create a draft agent for the new employee
    await tx.insert(agents).values({
      orgId: session.orgId,
      ownerEmployeeId: emp.id,
      name: `${emp.name.split(' ')[0]}'s Agent`,
      model: DEFAULT_AGENT_MODEL,
      status: 'draft',
    });

    return emp;
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'employee.create',
    resource: 'employee',
    resourceId: result.id,
    payload: { name: result.name, role: result.role },
  });

  return apiOk(result);
}
