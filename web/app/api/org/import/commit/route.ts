import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const Body = z.object({
  departments: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        parent: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
      })
    )
    .min(1),
  employees: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        email: z.string().email(),
        title: z.string().min(1).max(120),
        department: z.string().min(1),
        role: z.enum(['owner', 'admin', 'manager', 'employee']).default('employee'),
        accountMode: z.enum(['create', 'bind', 'none']).default('create'),
      })
    )
    .min(1),
});

/**
 * Legacy endpoint — NOW A NO-OP WITH VALIDATION.
 *
 * Historically `/api/org/import/commit` provisioned Better Auth users and
 * wrote the org tree in one shot. Per the 2026-04-24 design drift
 * (docs/plans/2026-04-24-e-commerce-mhma-os-ideation.md §6), that side-effect
 * has moved to the new `POST /api/org/save` endpoint, which runs from
 * `/organization` after the admin has had a chance to edit the draft.
 *
 * This route is kept for two reasons:
 *   1. The import flow still calls it to validate the parse result's shape
 *      before stashing the draft client-side.
 *   2. Backwards compat for any client that still posts here.
 *
 * No DB writes, no auth provisioning happen here.
 */
export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can commit org import');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'org.import.validate',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      departments: parsed.data.departments.length,
      employees: parsed.data.employees.length,
    },
  });

  // Echo the normalized draft back to the client so it can stash it in the
  // draft store with confidence that the shape is valid. No credentials, no
  // DB ids — those come from POST /api/org/save.
  return apiOk({
    draft: {
      departments: parsed.data.departments,
      employees: parsed.data.employees,
    },
    // Kept for old clients that destructure `credentials` / `createdEmployeeIds`.
    credentials: [],
    createdEmployeeIds: [],
  });
}
