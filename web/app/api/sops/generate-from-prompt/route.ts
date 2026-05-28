import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { generateSop } from '@/lib/ai/sop-generator';
import { loadOrgContextForSop } from '@/lib/sop/org-context';

/**
 * POST /api/sops/generate-from-prompt — single-agent AI generation.
 * Contract: api.md §8.5.
 *
 * Returns `{ data: { graph, warnings } }`. Caller (the wizard) reviews then
 * calls POST /api/sops with `{ name, description, graph }` to persist.
 */

const Body = z.object({
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  imageDataUrl: z
    .string()
    .max(8 * 1024 * 1024) // 8MB raw cap (compressed images ~ < 2MB)
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,/)
    .optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can generate SOPs');
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError('VALIDATION_FAILED', 'Invalid JSON body');
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  try {
    const org = await loadOrgContextForSop(session.orgId);
    const result = await generateSop({
      name: parsed.data.name,
      description: parsed.data.description,
      imageDataUrl: parsed.data.imageDataUrl ?? null,
      org,
    });
    return apiOk(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('AI disabled')) {
      return apiError('INTERNAL_ERROR', msg);
    }
    if (msg.includes('failed validation')) {
      return apiError('VALIDATION_FAILED', msg);
    }
    return apiError('INTERNAL_ERROR', `SOP generation failed: ${msg}`);
  }
}
