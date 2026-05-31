'use client';

import { useEffect, useState } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { api } from '@/lib/api-client';
import { Scale, X, BookOpenCheck } from 'lucide-react';

/**
 * M3 — 决策先例详情弹窗(React DOM 浮窗 z-index 13)
 *
 * 触发:store.selectedPrecedentId != null(PrecedentList 点击设置)
 * 内容:议题 / 3 方案(高亮被选)/ 拍板人+时间 / 理由 / 状态徽章 / [撤回] 按钮
 * 撤回:POST /precedents/[id]/supersede → 本地立即 removePrecedent(不死等 SSE,gotcha ④)
 */

type PrecedentDetail = {
  id: string;
  question: string;
  options: Array<{ label: string; text: string; risk: string; recommended: boolean }>;
  chosenOption: { label: string; text: string };
  rationale: string | null;
  decidedByName: string;
  decidedAt: string;
  status: 'active' | 'superseded';
  supersedesId: string | null;
  canRevoke: boolean;
};

export function PrecedentDetailModal() {
  const selectedId = useTheaterStore((s) => s.selectedPrecedentId);
  const setSelectedPrecedentId = useTheaterStore((s) => s.setSelectedPrecedentId);
  const removePrecedent = useTheaterStore((s) => s.removePrecedent);

  const [detail, setDetail] = useState<PrecedentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setError(null);
      return;
    }
    let aborted = false;
    setLoading(true);
    setError(null);
    api
      .get<PrecedentDetail>(`/api/theater/precedents/${selectedId}`)
      .then((d) => {
        if (!aborted) setDetail(d);
      })
      .catch(() => {
        if (!aborted) setError('加载详情失败');
      })
      .finally(() => {
        if (!aborted) setLoading(false);
      });
    return () => {
      aborted = true;
    };
  }, [selectedId]);

  if (!selectedId) return null;

  const close = () => setSelectedPrecedentId(null);

  const revoke = async () => {
    if (!detail) return;
    setRevoking(true);
    setError(null);
    try {
      await api.post(`/api/theater/precedents/${detail.id}/supersede`);
      // 本地立即移除 + 关闭(不死等 SSE)
      removePrecedent(detail.id);
      close();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg.includes('FORBIDDEN') ? '只有 CEO 或原决策人能撤回' : '撤回失败,请重试');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 13,
        width: 'min(560px, calc(100vw - 40px))',
        maxHeight: 'calc(100vh - 80px)',
        overflowY: 'auto',
        background: 'var(--theater-bg-deepest, #0d0c0a)',
        border: '2px solid var(--theater-accent, #f4c430)',
        borderRadius: 8,
        padding: 16,
        boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
        color: 'var(--theater-ink, #f4f3ee)',
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Scale size={18} color="var(--theater-accent, #f4c430)" />
        <strong style={{ fontSize: 14, color: 'var(--theater-accent, #f4c430)' }}>决策先例详情</strong>
        <button
          type="button"
          onClick={close}
          aria-label="关闭"
          style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: 'var(--theater-ink-muted, #888)', cursor: 'pointer' }}
        >
          <X size={18} />
        </button>
      </div>

      {loading && <div style={{ fontSize: 13, opacity: 0.7, padding: 12 }}>加载中...</div>}

      {detail && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span
              style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 10,
                background: detail.status === 'active' ? 'rgba(34,197,94,0.15)' : 'rgba(148,148,148,0.15)',
                color: detail.status === 'active' ? '#22c55e' : '#999',
                border: `1px solid ${detail.status === 'active' ? '#22c55e' : '#666'}`,
              }}
            >
              {detail.status === 'active' ? '● 生效中' : '○ 已撤回'}
            </span>
            {detail.supersedesId && (
              <span style={{ fontSize: 11, opacity: 0.6 }}>（替代了更早的一条规则）</span>
            )}
          </div>

          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{detail.question}</div>
          <div style={{ fontSize: 12, color: 'var(--theater-ink-muted, #999)', marginBottom: 12 }}>
            由 <strong style={{ color: 'var(--theater-accent, #f4c430)' }}>{detail.decidedByName}</strong> 于{' '}
            {formatDate(detail.decidedAt)} 拍板
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
            {detail.options.map((opt) => {
              const isChosen = opt.label === detail.chosenOption.label;
              return (
                <div
                  key={opt.label}
                  style={{
                    padding: '8px 10px',
                    border: `1px solid ${isChosen ? 'var(--theater-accent, #f4c430)' : 'var(--theater-border, #2a2a2a)'}`,
                    background: isChosen ? 'rgba(244,196,48,0.1)' : 'transparent',
                    borderRadius: 4,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <strong>
                      方案 {opt.label}
                      {isChosen ? ' ✓（被选）' : ''}
                    </strong>
                    : {opt.text}
                  </div>
                  {opt.risk && (
                    <div style={{ fontSize: 11, opacity: 0.6, marginTop: 2 }}>风险: {opt.risk}</div>
                  )}
                </div>
              );
            })}
          </div>

          {detail.rationale && (
            <div
              style={{
                fontSize: 12,
                padding: '8px 10px',
                background: 'rgba(244,196,48,0.05)',
                borderLeft: '2px solid var(--theater-accent, #f4c430)',
                marginBottom: 12,
              }}
            >
              <BookOpenCheck size={12} style={{ display: 'inline', marginRight: 4 }} />
              拍板理由: {detail.rationale}
            </div>
          )}

          {error && (
            <div style={{ fontSize: 12, color: 'var(--theater-warn, #ef4444)', marginBottom: 8 }}>{error}</div>
          )}

          {detail.status === 'active' && detail.canRevoke && (
            <button
              type="button"
              onClick={revoke}
              disabled={revoking}
              style={{
                background: 'transparent',
                color: 'var(--theater-warn, #ef4444)',
                border: '1px solid var(--theater-warn, #ef4444)',
                borderRadius: 4,
                padding: '8px 14px',
                cursor: revoking ? 'wait' : 'pointer',
                fontSize: 13,
                opacity: revoking ? 0.5 : 1,
              }}
            >
              {revoking ? '撤回中...' : '撤回这条规则'}
            </button>
          )}
          {detail.status === 'active' && !detail.canRevoke && (
            <div style={{ fontSize: 11, opacity: 0.5 }}>仅 CEO 或原决策人可撤回</div>
          )}
        </>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}
