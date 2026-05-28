import { NextRequest } from 'next/server';
import { convertToModelMessages, stepCountIs, streamText } from 'ai';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, employees, organizations } from '@/lib/db/schema';
import { apiError } from '@/lib/api-server';
import { aiModel } from '@/lib/ai/gateway';
import { buildAgentSystemPrompt } from '@/lib/ai/prompts';
import { buildAgentTools } from '@/lib/ai/tools';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const { id } = await ctx.params;

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.orgId, session.orgId)))
    .limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');

  // Only the owner employee may chat with this agent
  if (agent.ownerEmployeeId !== session.employeeId) {
    return apiError('FORBIDDEN', 'You can only chat with your own agent');
  }
  if (agent.status !== 'active') {
    return apiError('AGENT_NOT_ACTIVE', 'Agent is not active');
  }

  const [owner] = await db.select().from(employees).where(eq(employees.id, agent.ownerEmployeeId)).limit(1);
  const [org] = await db.select().from(organizations).where(eq(organizations.id, agent.orgId)).limit(1);
  if (!owner || !org) return apiError('NOT_FOUND', 'Owner or organization not found');

  const body = await req.json();
  const messages = body.messages ?? [];

  const system = buildAgentSystemPrompt({
    agent,
    owner,
    organization: org,
  });

  const tools = buildAgentTools({
    orgId: session.orgId,
    callerEmployeeId: session.employeeId,
    callerAgentId: agent.id,
  });

  const modelMessages = await convertToModelMessages(messages);

  const result = streamText({
    model: aiModel(agent.model),
    system,
    tools,
    stopWhen: stepCountIs(10),
    messages: modelMessages,
  });

  return result.toUIMessageStreamResponse();
}
