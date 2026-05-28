/**
 * Barrel for the small "global" utils that every component reaches for.
 *
 * Only `cn` + the two formatters are re-exported here. The rest of `utils/`
 * (image.ts, password.ts, draft-password.ts) is intentionally NOT on the
 * barrel — those are imported by explicit path (`@/lib/utils/image`,
 * `@/lib/utils/password`, `@/lib/utils/draft-password`) to keep next/
 * tree-shaking accurate and to make their server-only nature obvious at the
 * call site.
 *
 * Before 2026-05-19, `cn` + formatters lived at `lib/utils.ts` next to a
 * `lib/utils/` directory — a name collision (方案 B-1). The file was deleted
 * and its exports were split into `cn.ts` + `format.ts`; this barrel keeps
 * `import { cn } from '@/lib/utils'` working unchanged.
 */
export { cn } from './cn';
export { formatNumber, formatRelativeTime } from './format';
