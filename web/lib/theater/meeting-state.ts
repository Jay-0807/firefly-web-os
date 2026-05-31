import 'server-only';
import type { EscalationOption } from './meeting-runner';

/**
 * M1 v4.11 — 升级方案的内存缓存(meetingId → 3 options)
 *
 * Why this exists:
 *  meeting-runner 升级时生成的 3 方案需要让 /decide endpoint 读到,
 *  以便写 decision_precedent.options。两边解耦放在独立文件防循环 import。
 *
 * Notes:
 *  - 单进程内存,Vercel serverless 部分场景可能失效 → fallback 写默认 3 方案
 *  - 30 分钟 TTL,清理由 /decide 完成时主动 delete
 */

const cache = new Map<string, EscalationOption[]>();

export function cacheEscalationOptions(meetingId: string, options: EscalationOption[]): void {
  cache.set(meetingId, options);
}

export function consumeEscalationOptions(meetingId: string): EscalationOption[] | null {
  const v = cache.get(meetingId);
  cache.delete(meetingId);
  return v ?? null;
}

export function peekEscalationOptions(meetingId: string): EscalationOption[] | null {
  return cache.get(meetingId) ?? null;
}
