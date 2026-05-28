'use client';

import type { ReportData } from '@/lib/theater/report-schema';
import { useTheaterStore } from '@/lib/theater/store';
import { Check, X as XIcon, AlertTriangle, ChevronUp } from 'lucide-react';

type Props = {
  report: ReportData;
};

/**
 * 会议报告内容 — 嵌入 ConversationPanel 的"进行中会议"卡片 completed 态。
 * 4 段:摘要 / 决议 / 行动项 / 分歧 + 收起按钮。
 */
export function MeetingReportContent({ report }: Props) {
  const employees = useTheaterStore((s) => s.employees);
  const clearMeeting = useTheaterStore((s) => s.clearMeeting);
  const nameOf = (id: string) => employees[id]?.name ?? id;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 'var(--theater-text-sm)' }}>
      {/* 摘要 */}
      <section>
        <div style={section_title}>摘要</div>
        <div style={{ fontSize: 'var(--theater-text-base)', lineHeight: 1.55, color: 'var(--theater-ink)' }}>
          {report.summary}
        </div>
      </section>

      {/* 决议 */}
      <section>
        <div style={section_title}>决议</div>
        {report.decisions.length === 0 ? (
          <div style={empty_text}>无决议</div>
        ) : (
          <ul style={list_reset}>
            {report.decisions.map((d, i) => (
              <li key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 4 }}>
                {d.agreed ? (
                  <Check size={14} color="#9be564" style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <XIcon size={14} color="var(--theater-ink-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <span style={{ color: d.agreed ? 'var(--theater-ink)' : 'var(--theater-ink-muted)' }}>{d.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 行动项 */}
      <section>
        <div style={section_title}>行动项</div>
        {report.actionItems.length === 0 ? (
          <div style={empty_text}>无行动项</div>
        ) : (
          <ul style={list_reset}>
            {report.actionItems.map((a, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span style={{ color: 'var(--theater-ink-muted)' }}>•</span>
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--theater-accent)' }}>{nameOf(a.ownerEmployeeId)}</span>
                    <span style={{ color: 'var(--theater-ink)' }}> — {a.description}</span>
                    {a.deadline ? (
                      <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-faint)', marginTop: 2 }}>
                        截止: {a.deadline}
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 分歧 */}
      {report.dissents.length > 0 ? (
        <section>
          <div style={section_title}>分歧</div>
          <ul style={list_reset}>
            {report.dissents.map((d, i) => (
              <li key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 4 }}>
                <AlertTriangle size={14} color="#f4c430" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <span style={{ fontWeight: 600 }}>{nameOf(d.byEmployeeId)}</span>
                  <span style={{ color: 'var(--theater-ink-muted)' }}> — {d.reason}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 收起 */}
      <button
        type="button"
        onClick={() => clearMeeting()}
        style={{
          alignSelf: 'center',
          marginTop: 4,
          background: 'transparent',
          color: 'var(--theater-ink-muted)',
          border: '1px solid var(--theater-border)',
          borderRadius: 'var(--theater-radius-sm)',
          padding: '4px 14px',
          cursor: 'pointer',
          fontSize: 'var(--theater-text-xs)',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <ChevronUp size={12} />
        收起
      </button>
    </div>
  );
}

const section_title: React.CSSProperties = {
  fontSize: 'var(--theater-text-xs)',
  color: 'var(--theater-ink-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  marginBottom: 4,
  borderBottom: '1px solid var(--theater-border)',
  paddingBottom: 2,
};

const list_reset: React.CSSProperties = {
  listStyle: 'none',
  padding: 0,
  margin: 0,
};

const empty_text: React.CSSProperties = {
  color: 'var(--theater-ink-faint)',
  fontSize: 'var(--theater-text-xs)',
  fontStyle: 'italic',
};
