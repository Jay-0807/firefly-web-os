'use client';

import { useState, useEffect, useRef, type ReactNode } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { Maximize2, Minimize2, LogOut, Settings, PanelLeft, PanelRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

type ShellProps = {
  header?: ReactNode;
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
  bottomOverlay?: ReactNode;
};

export function Shell({ header, left, center, right, bottomOverlay }: ShellProps) {
  const t = useTranslations('theater');
  const rootRef = useRef<HTMLDivElement>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tooSmall, setTooSmall] = useState(false);

  const whipMode = useTheaterStore((s) => s.whipMode);
  const viewer = useTheaterStore((s) => s.viewer);

  useEffect(() => {
    const check = () => setTooSmall(window.innerWidth < 960);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const enterFullscreen = () => {
    rootRef.current?.requestFullscreen?.();
  };
  const exitFullscreen = () => {
    document.exitFullscreen?.();
  };

  if (tooSmall) {
    return (
      <div className="theater-unsupported">
        {t('shell.tooSmall')}
      </div>
    );
  }

  const collapseClass = [
    leftCollapsed && 'left-collapsed',
    rightCollapsed && 'right-collapsed',
    leftCollapsed && rightCollapsed && 'both-collapsed',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={rootRef}
      className={`theater-root ${whipMode ? 'whip-mode' : ''}`}
    >
      <div className={`theater-shell ${collapseClass}`}>
        <header className="theater-header">
          <strong style={{ fontSize: 14, color: 'var(--theater-accent)' }}>{t('shell.title')}</strong>
          <button
            type="button"
            onClick={() => setLeftCollapsed((v) => !v)}
            className="theater-icon-btn"
            aria-label={t('shell.toggleLeft')}
          >
            <PanelLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => setRightCollapsed((v) => !v)}
            className="theater-icon-btn"
            aria-label={t('shell.toggleRight')}
          >
            <PanelRight size={14} />
          </button>
          <span style={{ flex: 1 }} />
          {viewer ? (
            <span style={{ color: 'var(--theater-ink-muted)', fontSize: 12 }}>
              {t('shell.viewer', { name: viewer.employeeName, title: viewer.title })}
            </span>
          ) : null}
          <button
            type="button"
            onClick={isFullscreen ? exitFullscreen : enterFullscreen}
            className="theater-icon-btn"
            aria-label={isFullscreen ? t('shell.exitFullscreen') : t('shell.fullscreen')}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button type="button" className="theater-icon-btn" aria-label={t('shell.settings')}>
            <Settings size={14} />
          </button>
          <a href="/dashboard" className="theater-icon-btn" aria-label={t('shell.exit')}>
            <LogOut size={14} />
          </a>
        </header>

        <aside className="theater-left">{left}</aside>
        <main className="theater-center">{center}</main>
        <aside className="theater-right">{right}</aside>
      </div>
      {bottomOverlay}
    </div>
  );
}
