import { NextRequest } from 'next/server';
import { z } from 'zod';
import { eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import {
  departments,
  employees,
  agents,
  departmentMembers,
  agentSkills,
} from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { DEFAULT_AGENT_MODEL } from '@/lib/ai/gateway';
import {
  createUserForEmployee,
  bindExistingUser,
  normalizeEmail,
  type ProvisionResult,
} from '@/lib/auth/provisioning';
import { ensureBaselineSkills, defaultSkillsForRole } from '@/lib/skills/server';

// ---------------------------------------------------------------------------
// Request schema
// ---------------------------------------------------------------------------

const DeptInput = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  parentId: z.string().nullable(),
  description: z.string().nullable().optional(),
});

const EmpInput = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  email: z.string().email(),
  title: z.string().nullable().optional(),
  role: z.enum(['owner', 'admin', 'manager', 'employee']).default('employee'),
  departmentId: z.string().nullable(),
  accountMode: z.enum(['create', 'bind', 'none']).default('create'),
  // Only required when accountMode === 'create'; validated manually below.
  password: z.string().min(8).max(128).optional(),
  projectRole: z.string().nullable().optional(),
});

const Body = z.object({
  departments: z.array(DeptInput).min(1),
  employees: z.array(EmpInput).min(1),
});

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

/**
 * POST /api/org/save — commit the org chart draft to the database in one go.
 *
 * Called by /organization when the admin clicks the "Save" button. Takes the
 * full draft (post-editing), provisions Better Auth users for every
 * accountMode='create' row, then persists the org tree + draft agents +
 * baseline agent skills inside a single transaction.
 *
 * Contract (polish-plan §1 + api.md §18):
 *   - Non-tolerable error  → rollback, HTTP 500, code=SAVE_FAILED
 *   - Tolerable per-row error (bad email, conflict) → status='error' on that
 *     row, the rest still land, HTTP 200, partialFailure=true
 *   - Success → returns the fresh tree so the client can skip a re-fetch
 */
export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can save the org draft');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  // -------------------------------------------------------------------------
  // Owner-is-CEO invariant:
  // The signed-in operator MUST end up as a role='owner' employee bound to
  // their existing Better Auth user. Otherwise an import that doesn't include
  // the operator (a common LLM omission — extracted org charts rarely list
  // "the CEO who's typing this") leaves them orphaned and locked out of
  // /my-agent. We patch the draft in two ways:
  //   1. If a draft row has the operator's email → force role='owner' +
  //      accountMode='bind' (don't create a new Better Auth user, reuse).
  //   2. Otherwise → prepend a synthetic CEO row + demote any other 'owner'
  //      rows down to 'manager' so we never end up with two owners.
  // ---
  // Field-level changes (same shape as zod schema) so we can safely mutate.
  const operatorEmail = normalizeEmail(session.userEmail);
  const existingOperator = parsed.data.employees.find(
    (e) => normalizeEmail(e.email) === operatorEmail
  );
  if (existingOperator) {
    existingOperator.role = 'owner';
    existingOperator.accountMode = 'bind';
    existingOperator.password = undefined;
    // Demote any other 'owner' rows in the draft.
    for (const e of parsed.data.employees) {
      if (e !== existingOperator && e.role === 'owner') e.role = 'manager';
    }
  } else {
    // Demote first to avoid two owners after the prepend.
    for (const e of parsed.data.employees) {
      if (e.role === 'owner') e.role = 'manager';
    }
    parsed.data.employees.unshift({
      id: `__operator__${session.userId.slice(0, 12)}`,
      name: session.userName,
      email: operatorEmail,
      title: 'CEO',
      role: 'owner',
      departmentId: null,
      accountMode: 'bind',
      password: undefined,
      projectRole: null,
    });
  }

  // Manual password rule: accountMode='create' MUST carry a password (8+ chars).
  for (const e of parsed.data.employees) {
    if (e.accountMode === 'create' && !e.password) {
      return apiError(
        'VALIDATION_FAILED',
        `Employee '${e.name}' uses accountMode='create' but no password was supplied.`,
        { employeeId: e.id }
      );
    }
  }

  // -------------------------------------------------------------------------
  // Stage 1: user provisioning (OUTSIDE the db transaction so Better Auth can
  // manage its own transactional state). Per-row errors are captured but do
  // not abort the loop.
  // -------------------------------------------------------------------------
  const provisioned: Array<{ clientId: string; result: ProvisionResult }> = [];
  for (const e of parsed.data.employees) {
    if (e.accountMode === 'none') {
      provisioned.push({ clientId: e.id, result: { kind: 'no_login', email: normalizeEmail(e.email) } });
    } else if (e.accountMode === 'bind') {
      provisioned.push({ clientId: e.id, result: await bindExistingUser(e.email) });
    } else {
      provisioned.push({
        clientId: e.id,
        result: await createUserForEmployee({
          email: e.email,
          name: e.name,
          initialPassword: e.password!,
        }),
      });
    }
  }

  // -------------------------------------------------------------------------
  // Stage 2: persist org structure in a single transaction.
  //
  // Strategy: rows whose provisioning succeeded OR whose mode is 'no_login'
  // land in the DB. Rows with provisioning errors are reported back to the
  // client as status='error' and do NOT land — the admin fixes the issue and
  // clicks save again.
  // -------------------------------------------------------------------------
  let txResult:
    | {
        idMap: Map<string, string>; // clientEmpId → serverEmpId
        deptIdMap: Map<string, string>; // clientDeptId → serverDeptId
      }
    | null = null;

  try {
    txResult = await db.transaction(async (tx) => {
      // Wipe existing org graph for this org first so we land a clean tree.
      // (MVP: we support full-replace save. Incremental merge can land in V0.2.)
      const existingEmps = await tx
        .select({ id: employees.id })
        .from(employees)
        .where(eq(employees.orgId, session.orgId));
      const existingEmpIds = existingEmps.map((e) => e.id);
      if (existingEmpIds.length > 0) {
        await tx.delete(departmentMembers).where(inArray(departmentMembers.employeeId, existingEmpIds));
        await tx.delete(agentSkills).where(
          inArray(
            agentSkills.agentId,
            (
              await tx.select({ id: agents.id }).from(agents).where(eq(agents.orgId, session.orgId))
            ).map((r) => r.id)
          )
        );
        await tx.delete(agents).where(eq(agents.orgId, session.orgId));
        await tx.delete(employees).where(eq(employees.orgId, session.orgId));
      }
      await tx.delete(departments).where(eq(departments.orgId, session.orgId));

      // Insert departments first so we can map parentId.
      const deptIdMap = new Map<string, string>();
      for (const d of parsed.data.departments) {
        const [row] = await tx
          .insert(departments)
          .values({
            orgId: session.orgId,
            name: d.name,
            description: d.description ?? null,
          })
          .returning();
        deptIdMap.set(d.id, row.id);
      }
      // Wire up parent pointers in a second pass.
      for (const d of parsed.data.departments) {
        if (d.parentId && deptIdMap.has(d.parentId)) {
          await tx
            .update(departments)
            .set({ parentId: deptIdMap.get(d.parentId)! })
            .where(eq(departments.id, deptIdMap.get(d.id)!));
        }
      }

      // Ensure baseline skills once per org.
      const skillIdByName = await ensureBaselineSkills(tx, session.orgId);

      const empIdMap = new Map<string, string>();
      for (let i = 0; i < parsed.data.employees.length; i++) {
        const e = parsed.data.employees[i];
        const prov = provisioned[i].result;

        // Skip rows that errored during provisioning — they'll be reported as
        // status='error' and the admin can re-save after fixing.
        if (prov.kind === 'error') continue;

        const userId = prov.kind === 'created' || prov.kind === 'bound' ? prov.userId : null;

        const [emp] = await tx
          .insert(employees)
          .values({
            orgId: session.orgId,
            name: e.name,
            email: normalizeEmail(e.email),
            title: e.title ?? null,
            role: e.role,
            userId,
          })
          .returning();
        empIdMap.set(e.id, emp.id);

        const deptId = e.departmentId ? deptIdMap.get(e.departmentId) : null;
        if (deptId) {
          await tx.insert(departmentMembers).values({
            departmentId: deptId,
            employeeId: emp.id,
            role: e.role === 'manager' || e.role === 'admin' || e.role === 'owner' ? 'head' : 'member',
          });
        }

        const [agent] = await tx
          .insert(agents)
          .values({
            orgId: session.orgId,
            ownerEmployeeId: emp.id,
            name: `${e.name.split(' ')[0]}'s Agent`,
            model: DEFAULT_AGENT_MODEL,
            // active by default — the manual HITL "activate" step was removed
            // (per product call: org save = ready agents; only skills + prompt
            // need explicit init via the toolbar buttons).
            status: 'active',
          })
          .returning({ id: agents.id });

        const skillNames = defaultSkillsForRole(e.role);
        const skillRows = skillNames
          .map((name) => skillIdByName.get(name))
          .filter((id): id is string => Boolean(id))
          .map((skillId) => ({ agentId: agent.id, skillId, enabled: true }));
        if (skillRows.length > 0) {
          await tx.insert(agentSkills).values(skillRows);
        }
      }

      return { idMap: empIdMap, deptIdMap };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logAction({
      orgId: session.orgId,
      actorType: 'human',
      actorId: session.userId,
      action: 'org.save.failed',
      resource: 'organization',
      resourceId: session.orgId,
      payload: { error: msg },
    });
    return apiError('SAVE_FAILED', msg);
  }

  // -------------------------------------------------------------------------
  // Stage 3: build per-row result + fresh tree snapshot for the client.
  // -------------------------------------------------------------------------
  const results = parsed.data.employees.map((e, i) => {
    const prov = provisioned[i].result;
    const serverEmployeeId = txResult!.idMap.get(e.id);
    if (prov.kind === 'error') {
      return {
        employeeId: e.id,
        status: 'error' as const,
        error: { code: 'PROVISION_FAILED', message: prov.message },
      };
    }
    if (prov.kind === 'created') {
      return {
        employeeId: e.id,
        status: 'created' as const,
        userId: prov.userId,
        serverEmployeeId,
      };
    }
    if (prov.kind === 'bound') {
      return {
        employeeId: e.id,
        status: 'bound' as const,
        userId: prov.userId,
        serverEmployeeId,
      };
    }
    return {
      employeeId: e.id,
      status: 'no_login' as const,
      serverEmployeeId,
    };
  });

  const partialFailure = results.some((r) => r.status === 'error');

  // Re-fetch tree for the client so the org chart immediately reflects saved state.
  const freshDepts = await db
    .select({ id: departments.id, name: departments.name, parentId: departments.parentId })
    .from(departments)
    .where(eq(departments.orgId, session.orgId));
  const freshEmps = await db.select().from(employees).where(eq(employees.orgId, session.orgId));
  const freshMembers =
    freshEmps.length > 0
      ? await db
          .select()
          .from(departmentMembers)
          .where(inArray(departmentMembers.employeeId, freshEmps.map((e) => e.id)))
      : [];
  const memberByEmp = new Map(freshMembers.map((m) => [m.employeeId, m]));

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'org.save',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      departments: parsed.data.departments.length,
      employees: parsed.data.employees.length,
      created: results.filter((r) => r.status === 'created').length,
      bound: results.filter((r) => r.status === 'bound').length,
      errors: results.filter((r) => r.status === 'error').length,
      partialFailure,
    },
  });

  return apiOk({
    ok: true,
    partialFailure,
    results,
    tree: {
      departments: freshDepts,
      employees: freshEmps.map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        title: e.title,
        role: e.role,
        departmentId: memberByEmp.get(e.id)?.departmentId ?? null,
      })),
    },
  });
}
