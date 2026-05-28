import 'server-only';
import { env } from '@/lib/env';
// Re-export so existing server code can keep importing model constants from
// '@/lib/ai/gateway' without changing call sites. The actual literals live
// in './models' so Node scripts (seed, verify) can import them too without
// triggering server-only.
export {
  DEFAULT_AGENT_MODEL,
  DEFAULT_REVIEWER_MODEL,
  DEFAULT_OCR_MODEL,
} from './models';
import { DEFAULT_AGENT_MODEL } from './models';

/**
 * Every AI call in the app flows through this helper. If the Gateway key is
 * missing we throw a clear error *before* handing a bad request to the SDK,
 * so the API response shows "AI disabled: set AI_GATEWAY_API_KEY" instead of
 * a cryptic 401.
 */
export function aiModel(modelId: string = DEFAULT_AGENT_MODEL): string {
  if (!env.AI_GATEWAY_API_KEY) {
    throw new Error(
      'AI disabled: AI_GATEWAY_API_KEY is not set. ' +
        'Create one at https://vercel.com/dashboard/ai/gateway and put it in .env to enable agent chat, task decomposition, AI review, and knowledge search.'
    );
  }
  return modelId;
}
