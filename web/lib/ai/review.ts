import 'server-only';
import { generateObject } from 'ai';
import { z } from 'zod';
import { aiModel, DEFAULT_REVIEWER_MODEL } from './gateway';
import { buildReviewerSystemPrompt } from './prompts';

export const ReviewSchema = z.object({
  decision: z.enum(['pass', 'fail']),
  reason: z.string(),
  red_flags: z.array(z.string()),
  confidence: z.number().min(0).max(1),
});

export type AiReview = z.infer<typeof ReviewSchema>;

export async function runAiReview(args: {
  reviewerAgentName: string;
  reviewerEmployeeName: string;
  reviewerTitle: string;
  subordinateName: string;
  taskTitle: string;
  taskDescription: string;
  output: unknown;
  standards?: string;
}): Promise<AiReview> {
  const system = buildReviewerSystemPrompt({
    reviewerAgentName: args.reviewerAgentName,
    reviewerEmployeeName: args.reviewerEmployeeName,
    reviewerTitle: args.reviewerTitle,
    subordinateName: args.subordinateName,
    taskTitle: args.taskTitle,
    taskDescription: args.taskDescription,
    standards: args.standards,
  });

  const prompt = [
    `Task under review:`,
    `Title: ${args.taskTitle}`,
    `Description: ${args.taskDescription || '(none)'}`,
    ``,
    `Submitted output:`,
    '```json',
    JSON.stringify(args.output ?? null, null, 2),
    '```',
    ``,
    `Return the review object.`,
  ].join('\n');

  const { object } = await generateObject({
    model: aiModel(DEFAULT_REVIEWER_MODEL),
    schema: ReviewSchema,
    system,
    prompt,
  });

  return object;
}
