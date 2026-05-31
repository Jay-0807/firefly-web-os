'use client';

import { useEffect, useState, useRef } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { getTheaterBus } from '@/lib/theater/bus';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type MeetingStartResponse = {
  meetingId: string;
  selectedParticipants: Array<{ employeeId: string; name: string; title: string }>;
  expectedRounds: number;
};

export function TopicInputModal() {
  const t = useTranslations('theater');
  const tErr = useTranslations('errors');
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startMeeting = useTheaterStore((s) => s.startMeeting);

  useEffect(() => {
    const bus = getTheaterBus();
    let lastApproach = 0;
    const off = bus.on('meeting:approach-room', () => {
      const now = Date.now();
      if (now - lastApproach < 5_000) return;
      lastApproach = now;
      setOpen(true);
      setTopic('');
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    });
    return () => off();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const submit = async () => {
    const text = topic.trim();
    if (text.length < 3 || text.length > 100) {
      setError(t('meeting.topicLength'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await api.post<MeetingStartResponse>('/api/theater/meeting', { topic: text });
      startMeeting({
        meetingId: data.meetingId,
        topic: text,
        participantIds: data.selectedParticipants.map((p) => p.employeeId),
        status: 'gathering',
        transcript: [],
        reportArtifactId: null,
        report: null,
        escalation: null,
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
    <div
      role="dialog"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(13,12,10,0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        style={{
          background: 'var(--theater-bg-elevated)',
          color: 'var(--theater-ink)',
          padding: 20,
          borderRadius: 'var(--theater-radius-md)',
          minWidth: 420,
          border: '2px solid var(--theater-accent)',
          boxShadow: 'var(--theater-shadow-md)',
        }}
      >
        <h2 style={{ margin: 0, fontSize: 'var(--theater-text-lg)', color: 'var(--theater-accent)' }}>
          {t('meeting.startTitle')}
        </h2>
        <p style={{ marginTop: 4, marginBottom: 12, fontSize: 'var(--theater-text-sm)', color: 'var(--theater-ink-muted)' }}>
          {t('meeting.startSubtitle')}
        </p>
        <textarea
          ref={inputRef}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={t('meeting.topicPlaceholder')}
          maxLength={100}
          style={{
            width: '100%',
            background: 'var(--theater-bg-deepest)',
            color: 'var(--theater-ink)',
            border: '1px solid var(--theater-border)',
            borderRadius: 'var(--theater-radius-sm)',
            padding: 8,
            fontFamily: 'var(--theater-font-ui)',
            fontSize: 'var(--theater-text-base)',
            resize: 'none',
            height: 60,
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
        {error ? (
          <div style={{ color: 'var(--theater-error)', fontSize: 'var(--theater-text-sm)', marginTop: 6 }}>{error}</div>
        ) : null}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{
              background: 'transparent',
              color: 'var(--theater-ink-muted)',
              border: '1px solid var(--theater-border)',
              borderRadius: 'var(--theater-radius-sm)',
              padding: '6px 14px',
              cursor: 'pointer',
              fontSize: 'var(--theater-text-sm)',
            }}
          >
            {t('meeting.cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting || topic.trim().length < 3}
            style={{
              background: 'var(--theater-accent)',
              color: 'var(--theater-ink)',
              border: 'none',
              borderRadius: 'var(--theater-radius-sm)',
              padding: '6px 16px',
              cursor: submitting ? 'wait' : 'pointer',
              fontSize: 'var(--theater-text-sm)',
              opacity: submitting || topic.trim().length < 3 ? 0.5 : 1,
            }}
          >
            {submitting ? t('meeting.submitting') : t('meeting.start')}
          </button>
        </div>
      </div>
    </div>
  );
}
