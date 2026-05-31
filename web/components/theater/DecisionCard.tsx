'use client';

import { useState } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { getTheaterBus } from '@/lib/theater/bus';
import { Scale, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api-client';

/**
 * M1 v4.11 — 决策卡浮窗(React DOM 在 Phaser canvas 之上,z-index 14)
 *
 * 触发:store.currentMeeting.escalation != null(由 SSE theater.meeting.escalated 设置)
 * 关闭:CEO 拍板 / 否决 → POST /api/theater/meeting/[id]/decide → SSE recorded → clearEscalation
 *
 * AC-T7-1: escalation 非 null 时渲染
 * AC-T7-2: 4 按钮(批准 A/B/C + 否决)
 * AC-T7-3: ESC 不响应(防误关)
 * AC-T7-4: 拍板成功 → SSE 推回来 → store 清 escalation → 浮窗消失
 */

export function DecisionCard() {
  const currentMeeting = useTheaterStore((s) => s.currentMeeting);
  const escalation = currentMeeting?.escalation ?? null;
  const employees = useTheaterStore((s) => s.employees);
  const viewer = useTheaterStore((s) => s.viewer);

  const [rationale, setRationale] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!escalation || !currentMeeting) return null;

  const submit = async (option: 'A' | 'B' | 'C' | null) => {
    setSubmitting(true);
    setError(null);
    try {
      const body =
        option === null
          ? { dismissed: true }
          : {
              decisionOption: option,
              rationale: rationale.trim() || undefined,
              // 回传决策卡上的真实方案文本,保证 serverless 下先例文本保真
              clientOptions: escalation.options,
            };
      const res = await api.post<{ precedentId: string | null; recordedAt: string }>(
        `/api/theater/meeting/${currentMeeting.meetingId}/decide`,
        body,
      );
      setRationale('');

      // 关键(serverless):/decide 的 SSE decision.recorded 可能因 event-bus 跨实例
      // 隔离送不到本页面,所以拍板成功后**本地立即**清 escalation + 触发反馈,
      // 不再死等 SSE。SSE 若也到了,appendPrecedent 按 id 去重避免重复。
      const store = useTheaterStore.getState();
      if (option && res?.precedentId) {
        const chosen = escalation.options.find((o) => o.label === option);
        store.appendPrecedent({
          id: res.precedentId,
          question: currentMeeting.topic,
          chosenOption: { label: option, text: chosen?.text ?? '' },
          decidedByName: viewer?.employeeName ?? '老板',
          decidedAt: res.recordedAt ?? new Date().toISOString(),
        });
      }
      const meetingId = currentMeeting.meetingId;
      store.clearEscalation();
      // Phaser 金色闪光 + 清红色 overlay
      getTheaterBus().emit('decision:recorded', { precedentId: res?.precedentId ?? '', meetingId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // 显示后端真实错误(api-client 已把 error.message 透传到 err.message),
      // 仅对已知码给友好文案,其余直接显示真因方便排查
      if (msg.includes('FORBIDDEN') || msg.includes('CEO')) {
        setError('只有发起会议的 CEO 能拍板');
      } else if (msg.includes('CONFLICT') || msg.includes('无法拍板')) {
        setError('这个议题已经拍过板了');
      } else {
        setError(msg || '拍板失败,请重试');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const dissentNames = escalation.dissents
    .map((d) => employees[d.byEmployeeId]?.name ?? d.byEmployeeId.slice(0, 8))
    .slice(0, 2);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 20,
        transform: 'translateX(-50%)',
        zIndex: 14,
        width: 'min(620px, calc(100vw - 40px))',
        background: 'var(--theater-bg-deepest, #0d0c0a)',
        border: '2px solid var(--theater-warn, #ef4444)',
        borderRadius: 8,
        padding: 14,
        boxShadow: '0 12px 32px rgba(239,68,68,0.25)',
        color: 'var(--theater-ink, #f4f3ee)',
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <Scale size={18} color="var(--theater-warn, #ef4444)" />
        <strong style={{ fontSize: 14 }}>⚖️ 需要老板拍板</strong>
        <span style={{ marginLeft: 'auto', fontSize: 12, opacity: 0.7 }}>议题: {currentMeeting.topic}</span>
      </div>

      {dissentNames.length > 0 && (
        <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 8 }}>
          <AlertTriangle size={12} style={{ display: 'inline', marginRight: 4 }} />
          分歧主要在: {dissentNames.join(' / ')} 之间
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
        {escalation.options.map((opt) => (
          <div
            key={opt.label}
            style={{
              padding: '6px 10px',
              background: opt.recommended ? 'rgba(244,196,48,0.08)' : 'transparent',
              border: `1px solid ${opt.recommended ? 'var(--theater-accent, #f4c430)' : 'var(--theater-border, #2a2a2a)'}`,
              borderRadius: 4,
              fontSize: 13,
            }}
          >
            <div>
              <strong>方案 {opt.label}{opt.recommended ? ' ⭐(推荐)' : ''}:</strong> {opt.text}
            </div>
            {opt.risk && <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>风险: {opt.risk}</div>}
          </div>
        ))}
      </div>

      <textarea
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
        placeholder="可选:写一句拍板理由,会被沉淀进规则记录"
        maxLength={500}
        style={{
          width: '100%',
          minHeight: 40,
          background: 'var(--theater-bg-deepest, #0d0c0a)',
          color: 'var(--theater-ink, #f4f3ee)',
          border: '1px solid var(--theater-border, #2a2a2a)',
          borderRadius: 4,
          padding: '4px 8px',
          fontSize: 12,
          resize: 'vertical',
          marginBottom: 8,
        }}
      />

      <div
        style={{
          fontSize: 11,
          opacity: 0.65,
          marginBottom: 8,
          padding: '4px 8px',
          background: 'rgba(244,196,48,0.05)',
          borderLeft: '2px solid var(--theater-accent, #f4c430)',
        }}
      >
        AI 提议、人决策、责任在签字人
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(['A', 'B', 'C'] as const).map((label) => {
          const opt = escalation.options.find((o) => o.label === label);
          if (!opt) return null;
          return (
            <button
              key={label}
              type="button"
              onClick={() => submit(label)}
              disabled={submitting}
              style={{
                background: opt.recommended ? 'var(--theater-accent, #f4c430)' : 'rgba(244,196,48,0.15)',
                color: opt.recommended ? '#0d0c0a' : 'var(--theater-ink, #f4f3ee)',
                border: '1px solid var(--theater-accent, #f4c430)',
                borderRadius: 4,
                padding: '6px 12px',
                cursor: submitting ? 'wait' : 'pointer',
                fontSize: 12,
                opacity: submitting ? 0.5 : 1,
              }}
            >
              批准方案 {label}
              {opt.recommended ? '(推荐)' : ''}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => submit(null)}
          disabled={submitting}
          style={{
            background: 'transparent',
            color: 'var(--theater-warn, #ef4444)',
            border: '1px solid var(--theater-warn, #ef4444)',
            borderRadius: 4,
            padding: '6px 12px',
            cursor: submitting ? 'wait' : 'pointer',
            fontSize: 12,
            marginLeft: 'auto',
          }}
        >
          否决
        </button>
      </div>

      {error && (
        <div style={{ marginTop: 6, fontSize: 11, color: 'var(--theater-warn, #ef4444)' }}>{error}</div>
      )}
    </div>
  );
}
