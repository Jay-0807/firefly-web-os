import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * `cn` is the canonical class-name combinator used by every shadcn/ui-style
 * component in this codebase. It merges clsx variadic args + tailwind-merge
 * conflict resolution (so `cn('px-2', condition && 'px-4')` correctly keeps
 * the later utility).
 *
 * Previously lived at `lib/utils.ts` (alongside `lib/utils/` directory — a
 * name collision that depended on TS module-resolution precedence).
 * Moved to `lib/utils/cn.ts` 2026-05-19 as part of repo cleanup (方案 B-1).
 * `import { cn } from '@/lib/utils'` still works via `lib/utils/index.ts`
 * re-export — no caller changes needed.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
