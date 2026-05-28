import { NextRequest } from 'next/server';
import { z } from 'zod';
import { generateObject } from 'ai';
import { requireSession } from '@/lib/session';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { DEFAULT_OCR_MODEL, aiModel } from '@/lib/ai/gateway';

const Body = z.object({
  source: z.enum(['image', 'document', 'natural_language']),
  payload: z.object({
    // Either a public URL (easy but rare) OR a base64 data URL from a local file upload.
    imageUrl: z.string().url().optional(),
    imageDataUrl: z
      .string()
      .regex(/^data:image\/(jpeg|png|gif|webp);base64,/, 'Must be a data:image/... base64 URL')
      .max(8_000_000)
      .optional(),
    documentText: z.string().max(30_000).optional(),
    description: z.string().max(10_000).optional(),
  }),
});

function dataUrlToBuffer(dataUrl: string): Buffer {
  const match = dataUrl.match(/^data:image\/[a-z]+;base64,(.+)$/);
  if (!match) throw new Error('Invalid data URL');
  return Buffer.from(match[1], 'base64');
}

const OrgSchema = z.object({
  departments: z
    .array(
      z.object({
        name: z.string().min(1),
        parent: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
      })
    )
    .min(1),
  employees: z
    .array(
      z.object({
        name: z.string().min(1),
        email: z.string().email(),
        title: z.string().min(1),
        department: z.string().min(1),
        role: z.enum(['owner', 'admin', 'manager', 'employee']).default('employee'),
      })
    )
    .min(1),
});

function buildExtractPrompt(source: string, payload: z.infer<typeof Body>['payload']): string {
  const commonRules = `
Rules:
- Solid lines = reporting relationships. Dashed lines = dotted-line / matrix / cross-functional (record the primary manager only).
- Boxes grouped under a common header / colored band = one department. Nested boxes = sub-departments (set 'parent' accordingly).
- Map titles to roles: "CEO/Founder/Owner" → owner; "VP/Director/Head/Manager/主管/总监" → manager; "Admin/HR Admin/IT Admin" → admin; everything else → employee.
- For names lacking an email, fabricate one as firstname.lastname@acme.test. ALL emails MUST be entirely lowercase ASCII — no uppercase letters anywhere. Use pinyin without tone marks for Chinese (张三 → zhang.san@acme.test, 销售总监 → xiaoshou.zongjian@acme.test). Never mix cases inside a word.
- Each employee belongs to exactly ONE department (pick the most specific sub-department if nested).
- Ignore placeholder boxes like "Open Position" or "TBD" — skip, do not invent a name.`;

  if (source === 'natural_language') {
    return `Given this description of a company, extract the organizational structure.

Description:
${payload.description}
${commonRules}`;
  }
  if (source === 'document') {
    return `Extract the organizational structure from this document text. Normalize titles and departments.

Document:
${payload.documentText}
${commonRules}`;
  }
  return `Extract the organizational structure from the attached image (OCR + visual layout analysis).
${commonRules}`;
}

/**
 * Step 1 of 2: parse-only. Returns candidate departments + employees so the
 * admin can edit them in the UI before they become real DB records. No side
 * effects.
 */
export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can import organization structure');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const { source, payload } = parsed.data;
  const prompt = buildExtractPrompt(source, payload);

  // Build the image content block for vision: prefer the uploaded data URL,
  // fall back to the public URL. `generateObject` hands the buffer / URL to
  // the Anthropic provider which handles both shapes.
  let imagePart: { type: 'image'; image: Buffer | URL } | null = null;
  if (source === 'image') {
    if (payload.imageDataUrl) {
      try {
        imagePart = { type: 'image', image: dataUrlToBuffer(payload.imageDataUrl) };
      } catch {
        return apiError('VALIDATION_FAILED', 'Could not decode the uploaded image');
      }
    } else if (payload.imageUrl) {
      imagePart = { type: 'image', image: new URL(payload.imageUrl) };
    } else {
      return apiError('VALIDATION_FAILED', 'Image source requires imageDataUrl or imageUrl');
    }
  }

  const { object: parseResult } = await generateObject({
    model: aiModel(DEFAULT_OCR_MODEL),
    schema: OrgSchema,
    messages: imagePart
      ? [{ role: 'user', content: [{ type: 'text', text: prompt }, imagePart] }]
      : [{ role: 'user', content: prompt }],
  });

  return apiOk({ parseResult });
}
