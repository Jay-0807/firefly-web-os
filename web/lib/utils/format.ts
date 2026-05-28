/**
 * Number + relative-time formatters used across the UI.
 *
 * Previously lived at `lib/utils.ts` (alongside `lib/utils/` directory).
 * Moved here 2026-05-19 as part of repo cleanup (方案 B-1). `import { ... }
 * from '@/lib/utils'` still works via `lib/utils/index.ts` re-export.
 */

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
