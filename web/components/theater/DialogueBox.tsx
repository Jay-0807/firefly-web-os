'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { ChevronDown, User, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { humanizeError } from '@/lib/errors';

type Phase = 'input' | 'streaming' | 'done' | 'error';

export function DialogueBox() {
  const t = useTranslations('theater');
  const tErr = useTranslations('errors');
  const open = useTheaterStore((s) => s.dialogueOpen);
  const partnerId = useTheaterStore((s) => s.dialoguePartnerId);
  const employees = useTheaterStore((s) => s.employees);
  const closeDialogue = useTheaterStore((s) => s.closeDialogue);

  const partner = partnerId ? employees[partnerId] : null;
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [phase, setPhase] = useState<Phase>('input');
  const [userText, setUserText] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      setPhase('input');
      setUserText('');
      setReply('');
      setError(null);
      abortRef.current?.abort();
      abortRef.current = null;
    } else {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        closeDialogue();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closeDialogue]);

  const send = async () => {
    if (!partnerId || !userText.trim() || phase === 'streaming') return;
    const text = userText.trim();
    setUserText('');
    setPhase('streaming');
    setReply('');
    setError(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      // Streaming endpoint — apiFetch parses res.json() eagerly so we keep
      // raw fetch here. humanizeError still classifies any non-2xx / network
      // failure into the i18n keys so the surfaced text never leaks raw
      // provider strings or HTTP codes.
      const res = await fetch('/api/theater/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partnerEmployeeId: partnerId, message: text }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        setError(tErr(humanizeError(new Error(`HTTP ${res.status}`))));
        setPhase('error');
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setReply(acc);
      }
      setPhase('done');
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(tErr(humanizeError(err)));
      setPhase('error');
    }
  };

  if (!open) return null;

  return (
    <div className="theater-dialogue-overlay" role="dialog" aria-live="polite">
      <div className="theater-dialogue-avatar">
        <User size={28} color="var(--theater-ink-muted)" />
      </div>
      <div className="theater-dialogue-content">
        <div className="theater-dialogue-name">{partner?.name ?? '???'}</div>
        {phase === 'input' ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: '100%' }}>
            <textarea
              ref={inputRef}
              value={userText}
              onChange={(e) => setUserText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={t('dialogue.inputPlaceholder')}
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
              onClick={send}
              disabled={!userText.trim()}
              style={{
                background: 'var(--theater-accent)',
                color: 'var(--theater-ink)',
                border: 'none',
                borderRadius: 'var(--theater-radius-sm)',
                padding: '8px 12px',
                cursor: userText.trim() ? 'pointer' : 'not-allowed',
                opacity: userText.trim() ? 1 : 0.5,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 'var(--theater-text-sm)',
              }}
            >
              <Send size={14} />
              {t('dialogue.send')}
            </button>
          </div>
        ) : (
          <>
            <div className="theater-dialogue-text">
              {phase === 'error' ? (
                <span style={{ color: 'var(--theater-error)' }}>{error}</span>
              ) : (
                reply || (phase === 'streaming' ? t('dialogue.thinking') : '')
              )}
            </div>
            {phase === 'done' || phase === 'error' ? (
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => {
                    setPhase('input');
                    setReply('');
                    setError(null);
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--theater-border)',
                    color: 'var(--theater-ink)',
                    borderRadius: 'var(--theater-radius-sm)',
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 'var(--theater-text-xs)',
                  }}
                >
                  {t('dialogue.continue')}
                </button>
                <button
                  type="button"
                  onClick={closeDialogue}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--theater-border)',
                    color: 'var(--theater-ink-muted)',
                    borderRadius: 'var(--theater-radius-sm)',
                    padding: '4px 10px',
                    cursor: 'pointer',
                    fontSize: 'var(--theater-text-xs)',
                  }}
                >
                  {t('dialogue.close')}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
      {phase === 'done' ? (
        <div className="theater-dialogue-indicator">
          <ChevronDown size={14} />
        </div>
      ) : null}
    </div>
  );
}
