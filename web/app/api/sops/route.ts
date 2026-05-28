import { NextRequest } from 'next/server';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { sops } from '@/lib/db/schema';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const GraphSchema = z.object({
  nodes: z.array(
    z.object({
      id: z.string(),
      type: z.enum(['start', 'end', 'serial', 'parallel', 'race', 'review_gate', 'approval_gate']),
      position: z.object({ x: z.number(), y: z.number() }),
      data: z.object({
        label: z.string(),
        assignedAgentIds: z.array(z.string().uuid()).optional(),
        config: z.record(z.string(), z.unknown()).optional(),
        inputSchema: z.unknown().optional(),
        outputSchema: z.unknown().optional(),
      }),
    })
  ),
  edges: z.array(
    z.object({
      id: z.string(),
      source: z.string(),
      target: z.string(),
      // Edge behavior label ("notify" / "review" / etc). Optional; persisted
      // into the jsonb graph column. See ui.md §7.3.2.
      label: z.string().max(40).optional(),
    })
  ),
});

const CreateBody = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  graph: GraphSchema.optional(),
});

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const rows = await db
    .select()
    .from(sops)
    .where(eq(sops.orgId, session.orgId))
    .orderBy(desc(sops.createdAt));
  return apiOk(rows);
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can create SOPs');
  }

  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const defaultGraph: SopGraph = {
    nodes: [
      { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
      { id: 'end', type: 'end', position: { x: 0, y: 240 }, data: { label: 'End' } },
    ],
    edges: [{ id: 'e-start-end', source: 'start', target: 'end' }],
  };

  const [row] = await db
    .insert(sops)
    .values({
      orgId: session.orgId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      graph: (parsed.data.graph as SopGraph | undefined) ?? defaultGraph,
    })
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'sop.create',
    resource: 'sop',
    resourceId: row.id,
    payload: { name: row.name },
  });

  return apiOk(row);
}
