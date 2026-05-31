'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { Scale, BookOpen } from 'lucide-react';

/**
 * M1 v4.11 — 决策先例列表(ConversationPanel 第 2 区,常驻显示)
 *
 * 数据来源:
 *  - bootstrap 时一次性拉 → store.precedents
 *  - SSE theater.decision.recorded → appendPrecedent (最近一条置顶)
 *
 * AC-T7-5: 显示在 ConversationPanel 第 2 位
 */
export function PrecedentList() {
  const precedents = useTheaterStore((s) => s.precedents);
  const setSelectedPrecedentId = useTheaterStore((s) => s.setSelectedPrecedentId);

  return (
    <section>
      <h3
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--theater-text-sm)',
          color: 'var(--theater-ink-muted)',
          margin: '0 0 6px 0',
        }}
      >
        <BookOpen size={14} />
        决策先例
        <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>
          ({precedents.length})
        </span>
      </h3>
      {precedents.length === 0 ? (
        <div
          style={{
            color: 'var(--theater-ink-faint)',
            fontSize: 'var(--theater-text-sm)',
            padding: '8px 12px',
          }}
        >
          还没有沉淀过决策
        </div>
      ) : (
        precedents.map((p) => (
          <div
            key={p.id}
            className="theater-conversation-item"
            role="button"
            tabIndex={0}
            onClick={() => setSelectedPrecedentId(p.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setSelectedPrecedentId(p.id);
            }}
            style={{ cursor: 'pointer' }}
            title="点击查看详情 / 撤回"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
              }}
            >
              <Scale size={12} style={{ marginTop: 3, color: 'var(--theater-accent)' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 'var(--theater-text-sm)',
                    color: 'var(--theater-ink)',
                    lineHeight: 1.4,
                  }}
                >
                  {truncate(p.question, 60)}
                </div>
                <div
                  style={{
                    fontSize: 'var(--theater-text-xs)',
                    color: 'var(--theater-accent)',
                    marginTop: 3,
                  }}
                  title={p.chosenOption.text}
                >
                  → {p.chosenOption.label}: {truncate(p.chosenOption.text, 40)}
                </div>
                <div
                  style={{
                    fontSize: 'var(--theater-text-xs)',
                    color: 'var(--theater-ink-muted)',
                    marginTop: 2,
                  }}
                >
                  由 {p.decidedByName} 于 {relativeTime(p.decidedAt)} 拍板
                </div>
              </div>
            </div>
          </div>
        ))
      )}
    </section>
  );
}

function truncate(s: string, n: number): string {
  if (!s) return '';
  return s.length > n ? `${s.slice(0, n)}...` : s;
}

function relativeTime(iso: string): string {
  try {
    const t = new Date(iso).getTime();
    const diffMin = Math.floor((Date.now() - t) / 60000);
    if (diffMin < 1) return '刚刚';
    if (diffMin < 60) return `${diffMin} 分钟前`;
    const h = Math.floor(diffMin / 60);
    if (h < 24) return `${h} 小时前`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d} 天前`;
    return new Date(iso).toLocaleDateString('zh-CN');
  } catch {
    return iso.slice(0, 10);
  }
}
