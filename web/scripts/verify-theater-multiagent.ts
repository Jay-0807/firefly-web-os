/* eslint-disable no-console */
/**
 * Sanity check for theater multi-agent feature (M1 + M2):
 *  - all TOPIC_TEMPLATES pass zod schema
 *  - every spriteId referenced in templates exists in PERSONAS
 *  - every persona has a non-empty systemPrompt
 *
 * Run: pnpm tsx scripts/verify-theater-multiagent.ts
 */
import { TOPIC_TEMPLATES, TopicTemplateSchema } from '../lib/theater/topic-schema';
import { PERSONAS, getPersona } from '../lib/theater/personas';

let failed = 0;

for (const tpl of TOPIC_TEMPLATES) {
  const parsed = TopicTemplateSchema.safeParse(tpl);
  if (!parsed.success) {
    console.error(`[FAIL] template "${tpl.id}" failed zod:`, parsed.error.issues);
    failed++;
    continue;
  }
  for (const sprite of tpl.participantSpriteIds) {
    if (!PERSONAS[sprite]) {
      console.error(`[FAIL] template "${tpl.id}" references unknown sprite "${sprite}"`);
      failed++;
    }
  }
  console.log(`[ok] template ${tpl.id} (${tpl.title}) — ${tpl.participantSpriteIds.length} participants`);
}

const expectedSprites = ['ceo', 'coo', 'ops', 'pm', 'designer', 'cto', 'engineer', 'marketer', 'service', 'warehouse'];
for (const s of expectedSprites) {
  const p = getPersona(s);
  if (!p.systemPrompt || p.systemPrompt.length < 50) {
    console.error(`[FAIL] persona ${s} prompt too short: ${p.systemPrompt.length} chars`);
    failed++;
  } else {
    console.log(`[ok] persona ${s} (${p.role}) — ${p.systemPrompt.length} chars`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nAll theater multi-agent sanity checks passed.');
