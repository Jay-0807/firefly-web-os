'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { Zap } from 'lucide-react';

/**
 * 鞭策事件横幅 — 在底部显示最近一条 nudge 文本。
 * - DialogueBox 打开时不显示（让位）
 * - 字号 lg，比对话框还大一档，确保可读
 */
export function NudgeBanner() {
  const dialogueOpen = useTheaterStore((s) => s.dialogueOpen);
  const meeting = useTheaterStore((s) => s.currentMeeting);
  const nudges = useTheaterStore((s) => s.nudgeHistory);
  const latest = nudges[nudges.length - 1];

  // 会议进行中或对话打开时让位给 MeetingTranscriptBar / DialogueBox
  if (dialogueOpen || (meeting && meeting.status !== 'completed') || !latest) return null;

  return (
    <div className="theater-nudge-banner" role="status" aria-live="polite">
      <Zap size={18} color="var(--theater-accent)" />
      <span className="theater-nudge-banner-text">{latest.text}</span>
    </div>
  );
}
