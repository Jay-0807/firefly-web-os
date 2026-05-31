'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { getTheaterBus } from '@/lib/theater/bus';
import { Send, Users, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';
import { TOPIC_TEMPLATES, type TopicTemplate } from '@/lib/theater/topic-schema';

/**
 * 召开会议输入条 — 底部 bar 形式（与 DialogueBox 同样式）。
 * - 触发：CEO 走进会议室时收到 'meeting:approach-room' 事件
 * - 提交：POST /api/theater/meeting → emit 'meeting:gathering' 让所有非-CEO 员工寻路过来
 * - z-index 11 > DialogueBox(10) > NudgeBanner(9)：互斥优先级
 */
type MeetingStartResponse = {
  meetingId: string;
  selectedParticipants: Array<{ employeeId: string; name: string; title: string }>;
  expectedRounds: number;
};

export function MeetingTopicBar() {
  const tErr = useTranslations('errors');
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startMeeting = useTheaterStore((s) => s.startMeeting);
  const pushNudge = useTheaterStore((s) => s.pushNudge);
  const employees = useTheaterStore((s) => s.employees);
  const viewer = useTheaterStore((s) => s.viewer);

  useEffect(() => {
    const bus = getTheaterBus();
    let lastApproach = 0;
    const offApproach = bus.on('meeting:approach-room', () => {
      const now = Date.now();
      if (now - lastApproach < 5_000) return;
      lastApproach = now;
      setOpen(true);
      setTopic('');
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    });
    // 玩家走出会议室 → 自动关闭
    const offLeave = bus.on('meeting:leave-room', () => setOpen(false));
    return () => {
      offApproach();
      offLeave();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const submit = async (template?: TopicTemplate) => {
    const text = (template?.title ?? topic).trim();
    if (text.length < 3 || text.length > 100) {
      setError('议题需要 3-100 字');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const reqBody = template ? { topic: text, templateId: template.id } : { topic: text };
      const data = await api.post<MeetingStartResponse>('/api/theater/meeting', reqBody);
      const meetingId = data.meetingId;
      const apiPicked = data.selectedParticipants.map((p) => p.employeeId);

      startMeeting({
        meetingId,
        topic: text,
        participantIds: apiPicked,
        status: 'gathering',
        transcript: [],
        reportArtifactId: null,
        report: null,
        escalation: null,
      });

      // 视觉召集:始终跟后端返回的真实参与者一致(避免"视觉 8 人 / 实际 1 人"的不一致)
      // 如果 apiPicked 为空(理论上不会,后端 NO_PARTICIPANTS 已经报错),兜底用全员
      const visualIds =
        apiPicked.length > 0
          ? apiPicked.slice(0, 8)
          : Object.values(employees)
              .map((e) => e.id)
              .filter((id) => id !== viewer?.employeeId)
              .slice(0, 8);

      const bus = getTheaterBus();
      bus.emit('meeting:gathering', {
        meetingId,
        participantIds: visualIds,
        topic: text,
      });

      pushNudge({
        id: `meeting-${Date.now()}`,
        fromEmployeeId: viewer?.employeeId ?? '',
        toEmployeeId: '',
        text: `你召集了 ${visualIds.length} 位员工开会:${text}`,
        ts: new Date().toISOString(),
      });

      setOpen(false);
    } catch (err) {
      setError(tErr(humanizeError(err)));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="theater-dialogue-overlay" role="dialog" aria-live="polite" style={{ zIndex: 11 }}>
      <div className="theater-dialogue-avatar">
        <Users size={28} color="var(--theater-accent)" />
      </div>
      <div className="theater-dialogue-content">
        <div className="theater-dialogue-name">召开会议 — 选模板或输入议题</div>
        <div
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            marginBottom: 6,
            alignItems: 'center',
          }}
        >
          <Sparkles size={12} color="var(--theater-accent)" />
          {TOPIC_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => submit(tpl)}
              disabled={submitting}
              style={{
                background: 'transparent',
                color: 'var(--theater-accent)',
                border: '1px solid var(--theater-border)',
                borderRadius: 12,
                padding: '2px 10px',
                cursor: submitting ? 'wait' : 'pointer',
                fontSize: 'var(--theater-text-xs)',
                opacity: submitting ? 0.5 : 1,
                whiteSpace: 'nowrap',
              }}
              title={tpl.initialQuestion}
            >
              {tpl.title}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <textarea
            ref={inputRef}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="或自定义议题:讨论双十一运营策略"
            maxLength={100}
            style={{
              flex: 1,
              background: 'var(--theater-bg-deepest)',
              color: 'var(--theater-ink)',
              border: '1px solid var(--theater-border)',
              borderRadius: 'var(--theater-radius-sm)',
              padding: '6px 8px',
              fontFamily: 'var(--theater-font-dialogue)',
              fontSize: 'var(--theater-text-base)',
              resize: 'none',
              height: 60,
              outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={() => submit()}
            disabled={submitting || topic.trim().length < 3}
            style={{
              background: 'var(--theater-accent)',
              color: 'var(--theater-ink)',
              border: 'none',
              borderRadius: 'var(--theater-radius-sm)',
              padding: '8px 12px',
              cursor: submitting ? 'wait' : 'pointer',
              opacity: submitting || topic.trim().length < 3 ? 0.5 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 'var(--theater-text-sm)',
            }}
          >
            <Send size={14} />
            {submitting ? '召集中...' : '召集'}
          </button>
        </div>
        {error ? (
          <div style={{ color: 'var(--theater-error)', fontSize: 'var(--theater-text-xs)', marginTop: 4 }}>
            {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
