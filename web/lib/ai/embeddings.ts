import 'server-only';
import { embedMany, embed } from 'ai';

const DEFAULT_EMBED_MODEL = 'openai/text-embedding-3-small';

/**
 * Embed a single string through the Vercel AI Gateway.
 * 1536-dim matches the `vector(1536)` column in `knowledge_documents`.
 */
export async function embedText(input: string): Promise<number[]> {
  const { embedding } = await embed({
    model: DEFAULT_EMBED_MODEL,
    value: input,
  });
  return embedding;
}

export async function embedTexts(inputs: string[]): Promise<number[][]> {
  const { embeddings } = await embedMany({
    model: DEFAULT_EMBED_MODEL,
    values: inputs,
  });
  return embeddings;
}
