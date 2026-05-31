'use client';

import { useTheaterStore } from '@/lib/theater/store';
import { useTranslations } from 'next-intl';
import { MessageSquare, FileText, Zap, Radio, Star } from 'lucide-react';
import { MeetingReportContent } from './MeetingReportContent';
import { PrecedentList } from './PrecedentList';

export function ConversationPanel() {
  const t = useTranslations('theater');
  const conversations = useTheaterStore((s) => s.conversations);
  const employees = useTheaterStore((s) => s.employees);
  const currentMeeting = useTheaterStore((s) => s.currentMeeting);
  const nudgeHistory = useTheaterStore((s) => s.nudgeHistory);

  const dialogues = conversations.filter((c) => c.kind === 'dialogue');
  const meetings = conversations.filter((c) => c.kind === 'meeting');
  const recentNudges = [...nudgeHistory].reverse().slice(0, 20);
  // 现役会议 = 进行中 OR completed(含报告);收起后 currentMeeting 才置 null
  const meetingShown = currentMeeting !== null;
  const meetingCompleted = currentMeeting?.status === 'completed';

  return (
    <div style={{ padding: '12px 10px', height: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ fontSize: 'var(--theater-text-md)', margin: 0, color: 'var(--theater-ink)' }}>
        {t('conversation.title')}
      </h2>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* 现役会议卡 — 进行中显示 transcript / completed 显示报告 */}
        {meetingShown && currentMeeting ? (
          <section
            style={{
              border: '1px solid var(--theater-accent)',
              borderRadius: 'var(--theater-radius-sm)',
              padding: '10px 12px',
              background: 'rgba(244, 196, 48, 0.06)',
            }}
          >
            <h3
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 'var(--theater-text-sm)',
                color: 'var(--theater-accent)',
                margin: '0 0 6px 0',
              }}
            >
              {meetingCompleted ? <Star size={14} /> : <Radio size={14} />}
              {meetingCompleted ? '会议报告' : '进行中'}:{currentMeeting.topic}
              {!meetingCompleted ? (
                <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>
                  {currentMeeting.status}
                </span>
              ) : null}
            </h3>
            <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-muted)', marginBottom: 8 }}>
              {t('conversation.participants', { count: currentMeeting.participantIds.length })}
            </div>
            {meetingCompleted && currentMeeting.report ? (
              <MeetingReportContent report={currentMeeting.report} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                {currentMeeting.transcript.length === 0 ? (
                  <div style={{ color: 'var(--theater-ink-faint)', fontSize: 'var(--theater-text-sm)' }}>
                    等待发言中...
                  </div>
                ) : (
                  currentMeeting.transcript.map((row, idx) => {
                    const speaker = employees[row.speakerEmployeeId];
                    return (
                      <div key={idx}>
                        <div
                          style={{
                            fontSize: 'var(--theater-text-sm)',
                            color: 'var(--theater-accent)',
                            marginBottom: 2,
                          }}
                        >
                          {speaker?.name ?? row.speakerEmployeeId} · 第 {row.round} 轮
                        </div>
                        <div style={{ fontSize: 'var(--theater-text-base)', lineHeight: 1.5, color: 'var(--theater-ink)' }}>
                          {row.chunk}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        ) : null}

        {/* M1 v4.11 决策先例区 — 常驻第 2 位,体现"流程在长出来" */}
        <PrecedentList />

        {/* 会话(1对1) */}
        <section>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--theater-text-sm)', color: 'var(--theater-ink-muted)', margin: '0 0 6px 0' }}>
            <MessageSquare size={14} />
            {t('conversation.dialogues')}
            <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>({dialogues.length})</span>
          </h3>
          {dialogues.length === 0 ? (
            <div style={{ color: 'var(--theater-ink-faint)', fontSize: 'var(--theater-text-sm)', padding: '8px 12px' }}>
              {t('conversation.emptyDialogues')}
            </div>
          ) : (
            dialogues.map((c) => (
              <div key={c.id} className="theater-conversation-item">
                <div style={{ fontSize: 'var(--theater-text-sm)', marginBottom: 4 }}>
                  {c.partnerEmployeeId ? employees[c.partnerEmployeeId]?.name : ''}
                </div>
                <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-muted)' }}>
                  {t('conversation.messageCount', { n: c.messageCount })}
                </div>
              </div>
            ))
          )}
        </section>

        {/* 鞭策记录 */}
        <section>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--theater-text-sm)', color: 'var(--theater-ink-muted)', margin: '0 0 6px 0' }}>
            <Zap size={14} />
            鞭策记录
            <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>({recentNudges.length})</span>
          </h3>
          {recentNudges.length === 0 ? (
            <div style={{ color: 'var(--theater-ink-faint)', fontSize: 'var(--theater-text-sm)', padding: '8px 12px' }}>
              暂无鞭策记录
            </div>
          ) : (
            recentNudges.map((n) => (
              <div key={n.id} className="theater-conversation-item">
                <div style={{ fontSize: 'var(--theater-text-sm)', marginBottom: 4, color: 'var(--theater-ink)' }}>
                  {n.text}
                </div>
                <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-muted)' }}>
                  {new Date(n.ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            ))
          )}
        </section>

        {/* 历史会议 */}
        <section>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--theater-text-sm)', color: 'var(--theater-ink-muted)', margin: '0 0 6px 0' }}>
            <FileText size={14} />
            {t('conversation.meetings')}
            <span style={{ marginLeft: 'auto', color: 'var(--theater-ink-faint)' }}>({meetings.length})</span>
          </h3>
          {meetings.length === 0 ? (
            <div style={{ color: 'var(--theater-ink-faint)', fontSize: 'var(--theater-text-sm)', padding: '8px 12px' }}>
              {t('conversation.emptyMeetings')}
            </div>
          ) : (
            meetings.map((c) => (
              <div key={c.id} className="theater-conversation-item">
                <div style={{ fontSize: 'var(--theater-text-sm)', marginBottom: 4 }}>{c.topic}</div>
                <div style={{ fontSize: 'var(--theater-text-xs)', color: 'var(--theater-ink-muted)' }}>
                  {t('conversation.messageCount', { n: c.messageCount })}
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
