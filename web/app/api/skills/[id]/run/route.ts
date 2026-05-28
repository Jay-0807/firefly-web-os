import { NextRequest } from 'next/server';
import { z } from 'zod';
import { generateText } from 'ai';
import { and, eq, isNull, or } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { skills } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { aiModel } from '@/lib/ai/gateway';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Jobs critique §1 P0 — "Run" inside the editor dialog.  Contract (polish
// plan §6): user writes a skill, hits Run, pastes a sample user message,
// sees the model's output *without leaving this page*.  We wire through
// the same Vercel AI Gateway + @ai-sdk/anthropic path used by agent chat
// (see /api/agents/[id]/chat) but in non-streaming single-shot form.

const RunBody = z.object({
  userMessage: z.string().min(1).max(8_000),
  model: z.string().optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const parsed = RunBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [skill] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), or(eq(skills.orgId, session.orgId), isNull(skills.orgId))))
    .limit(1);
  if (!skill) return apiError('NOT_FOUND', 'Skill not found');

  // Compose a system prompt that frames the skill body as the active
  // playbook.  We wrap with a small preamble so the model knows this is
  // a dry run for skill authoring, not a production agent conversation.
  const system = [
    'You are simulating an agent that has just activated the following skill.',
    'Respond in the skill\'s voice and follow its instructions exactly.',
    'Keep the output concise and demonstrate how the skill would handle the user\'s message.',
    '',
    '--- SKILL ---',
    skill.body,
    '--- END SKILL ---',
  ].join('\n');

  // Single-shot LLM call with a 30 s hard abort so a long-hanging request
  // can't freeze the dialog.  AI SDK v6 uses maxOutputTokens (not maxTokens)
  // and honours AbortController via the options bag.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const result = await generateText({
      model: aiModel(parsed.data.model),
      system,
      prompt: parsed.data.userMessage,
      maxOutputTokens: 1024,
      abortSignal: controller.signal,
    });

    return apiOk({
      output: result.text,
      usage: {
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
        totalTokens: result.usage?.totalTokens ?? 0,
      },
      finishReason: result.finishReason ?? 'unknown',
      skill: { id: skill.id, name: skill.name, version: skill.version },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    // Distinguish gateway-not-configured from everything else so the UI
    // can show a more actionable hint.
    if (msg.startsWith('AI disabled:')) {
      return apiError('VALIDATION_FAILED', msg);
    }
    if (controller.signal.aborted) {
      return apiError('VALIDATION_FAILED', 'Model call timed out after 30 s.');
    }
    return apiError('INTERNAL_ERROR', `Skill run failed: ${msg}`);
  } finally {
    clearTimeout(timeout);
  }
}
