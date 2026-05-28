import { NextRequest } from 'next/server';
import { generateObject } from 'ai';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, agents, employees, departments, departmentMembers } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { aiModel, DEFAULT_AGENT_MODEL } from '@/lib/ai/gateway';

const DecompositionSchema = z.object({
  reasoning: z.string().describe('One short paragraph explaining the decomposition strategy.'),
  subtasks: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string(),
        assigneeEmployeeEmail: z
          .string()
          .describe(
            'The email of the employee that should own this subtask. Pick from the provided org roster.'
          ),
        dependsOn: z
          .array(z.number())
          .default([])
          .describe(
            'Indices (0-based) of other subtasks in this array that must finish before this one starts.'
          ),
      })
    )
    .min(1),
});

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const { id } = await ctx.params;

  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.orgId, session.orgId)))
    .limit(1);
  if (!task) return apiError('NOT_FOUND', 'Task not found');
  if (task.ownerEmployeeId !== session.employeeId && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only the task owner (or an admin) can request decomposition');
  }

  // Gather org roster so the AI can assign realistic owners
  const roster = await db
    .select({
      id: employees.id,
      name: employees.name,
      email: employees.email,
      title: employees.title,
      departmentName: departments.name,
    })
    .from(employees)
    .leftJoin(departmentMembers, eq(departmentMembers.employeeId, employees.id))
    .leftJoin(departments, eq(departmentMembers.departmentId, departments.id))
    .where(eq(employees.orgId, session.orgId));

  const rosterText = roster
    .map((e) => `- ${e.name} <${e.email}> — ${e.title ?? 'Employee'} (${e.departmentName ?? 'No department'})`)
    .join('\n');

  const prompt = [
    `You are decomposing a task into actionable subtasks.`,
    `Parent task: ${task.title}`,
    `Description: ${task.description ?? '(none)'}`,
    ``,
    `Available people to assign subtasks to (pick email exactly):`,
    rosterText,
    ``,
    `Produce 2-6 subtasks. Each subtask must be small enough for one person to own end-to-end. Keep titles under 12 words.`,
  ].join('\n');

  const { object } = await generateObject({
    model: aiModel(DEFAULT_AGENT_MODEL),
    schema: DecompositionSchema,
    prompt,
  });

  // Attach resolved employeeIds for each subtask (by email lookup)
  const emailToId = new Map(roster.map((r) => [r.email.toLowerCase(), r.id]));
  const enriched = {
    ...object,
    subtasks: object.subtasks.map((s) => ({
      ...s,
      assigneeEmployeeId: emailToId.get(s.assigneeEmployeeEmail.toLowerCase()) ?? null,
    })),
  };

  await db.update(tasks).set({ decomposition: enriched }).where(eq(tasks.id, id));

  await logAction({
    orgId: session.orgId,
    actorType: 'agent',
    actorId: session.employeeId,
    action: 'task.decompose.proposed',
    resource: 'task',
    resourceId: id,
    payload: { subtaskCount: enriched.subtasks.length },
  });

  return apiOk({ decomposition: enriched });
}
