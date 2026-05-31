'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { Sparkles, BookOpenCheck } from 'lucide-react';

/**
 * M2 v4.11 — "流程在长出来" 对比卡
 *
 * 触发:SSE theater.meeting.precedent_applied → store.matchedPrecedent
 * 自动 8 秒后清(sse-client setTimeout)
 *
 * 视觉:右上区,金色边框,体现"AI 复用了上次老板的决定"
 */
export function PrecedentMatchedCard() {
  const matched = useTheaterStore((s) => s.matchedPrecedent);
  const clearMatchedPrecedent = useTheaterStore((s) => s.clearMatchedPrecedent);

  if (!matched) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 80,
        right: 20,
        zIndex: 12,
        width: 'min(380px, calc(100vw - 40px))',
        background: 'var(--theater-bg-deepest, #0d0c0a)',
        border: '2px solid var(--theater-accent, #f4c430)',
        borderRadius: 8,
        padding: 12,
        boxShadow: '0 8px 24px rgba(244,196,48,0.25)',
        color: 'var(--theater-ink, #f4f3ee)',
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <Sparkles size={16} color="var(--theater-accent, #f4c430)" />
        <strong style={{ fontSize: 13, color: 'var(--theater-accent, #f4c430)' }}>
          流程在长出来 — 命中决策先例
        </strong>
        <button
          type="button"
          onClick={clearMatchedPrecedent}
          aria-label="关闭"
          style={{
            marginLeft: 'auto',
            background: 'transparent',
            border: 'none',
            color: 'var(--theater-ink-muted, #888)',
            cursor: 'pointer',
            fontSize: 14,
          }}
        >
          ×
        </button>
      </div>

      <div
        style={{
          fontSize: 12,
          opacity: 0.85,
          marginBottom: 8,
          lineHeight: 1.5,
        }}
      >
        AI 识别本议题跟历史规则一致 (距离 {matched.distance.toFixed(2)}),无需重新讨论。
      </div>

      <div
        style={{
          padding: '6px 8px',
          background: 'rgba(244,196,48,0.08)',
          borderLeft: '2px solid var(--theater-accent, #f4c430)',
          fontSize: 12,
          marginBottom: 6,
        }}
      >
        <div style={{ marginBottom: 3 }}>
          <BookOpenCheck size={12} style={{ display: 'inline', marginRight: 4 }} />
          <strong>上次议题:</strong>
        </div>
        <div style={{ opacity: 0.9 }}>{matched.precedentQuestion.slice(0, 80)}</div>
      </div>

      <div
        style={{
          fontSize: 12,
          color: 'var(--theater-accent, #f4c430)',
          marginBottom: 4,
        }}
      >
        → 方案 {matched.chosenOption.label}: {matched.chosenOption.text.slice(0, 80)}
      </div>

      <div
        style={{
          fontSize: 11,
          color: 'var(--theater-ink-muted, #888)',
        }}
      >
        由 {matched.decidedByName} 于 {formatDate(matched.decidedAt)} 拍板 · agent 自动对齐
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('zh-CN');
  } catch {
    return iso.slice(0, 10);
  }
}
