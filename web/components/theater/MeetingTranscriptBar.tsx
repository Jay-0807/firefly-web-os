'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { getTheaterBus } from '@/lib/theater/bus';
import { Users, X } from 'lucide-react';

/**
 * 会议进行中底部条 — 显示最新一条 transcript（说话人 + 内容）。
 * - 会议状态在 'gathering' / 'discussing' / 'reporting' 期间显示
 * - DialogueBox 打开时让位
 * - z-index 10,与 DialogueBox 同级（互斥使用）
 */
export function MeetingTranscriptBar() {
  const meeting = useTheaterStore((s) => s.currentMeeting);
  const employees = useTheaterStore((s) => s.employees);
  const dialogueOpen = useTheaterStore((s) => s.dialogueOpen);
  const clearMeeting = useTheaterStore((s) => s.clearMeeting);

  if (!meeting) return null;
  if (dialogueOpen) return null;
  // 注意:status === 'completed' 也保留显示,但内容切换为"会议结束·报告已生成"提示

  const dismiss = () => {
    const bus = getTheaterBus();
    // 通知 scene → dispersAfterMeeting 让 NPC 各回工位
    // 构造一个最小 report 供 event payload 类型校验
    bus.emit('meeting:completed', {
      meetingId: meeting.meetingId,
      report: {
        summary: '会议被主动解散,无完整报告。',
        decisions: [],
        actionItems: [],
        dissents: [],
      },
    });
    clearMeeting();
  };

  const last = meeting.transcript[meeting.transcript.length - 1];
  const speakerName = last
    ? employees[last.speakerEmployeeId]?.name ?? last.speakerEmployeeId
    : null;

  // 会议状态文本（无 transcript 时显示状态）
  const statusText: Record<string, string> = {
    gathering: '员工正在赶往会议室...',
    discussing: '讨论中...',
    reporting: '正在生成会议报告...',
    completed: '会议已结束',
  };

  return (
    <div className="theater-dialogue-overlay" role="status" aria-live="polite" style={{ zIndex: 10 }}>
      <div className="theater-dialogue-avatar">
        <Users size={28} color="var(--theater-accent)" />
      </div>
      <div className="theater-dialogue-content">
        {meeting.status === 'completed' ? (
          <>
            <div className="theater-dialogue-name">★ 会议结束 · 报告已生成</div>
            <div className="theater-dialogue-text" style={{ color: 'var(--theater-ink-muted)' }}>
              查看右侧"会议报告"卡片
            </div>
          </>
        ) : (
          <>
            <div className="theater-dialogue-name">
              {last ? `${speakerName} · 第 ${last.round} 轮` : `会议:${meeting.topic}`}
            </div>
            <div className="theater-dialogue-text">
              {last ? last.chunk : statusText[meeting.status] ?? ''}
            </div>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={meeting.status === 'completed' ? clearMeeting : dismiss}
        title={meeting.status === 'completed' ? '收起' : '解散会议'}
        style={{
          alignSelf: 'flex-start',
          background: 'transparent',
          border: '1px solid var(--theater-border)',
          color: 'var(--theater-ink-muted)',
          borderRadius: 'var(--theater-radius-sm)',
          padding: '6px 10px',
          cursor: 'pointer',
          fontSize: 'var(--theater-text-sm)',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <X size={14} />
        {meeting.status === 'completed' ? '收起' : '解散'}
      </button>
    </div>
  );
}
