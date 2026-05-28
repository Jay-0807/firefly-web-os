'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bot,
  LayoutDashboard,
  Network,
  Workflow,
  MessagesSquare,
  Sparkles,
  BookOpen,
  Clapperboard,
  Settings,
  Bell,
  Search,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { DeadlockWatcher } from '@/components/shared/deadlock-watcher';
import { FirstLoginOnboarding } from '@/components/shared/first-login-onboarding';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { AppSession } from '@/lib/session';

const NAV = [
  { href: '/my-agent' as const, key: 'myAgent', Icon: Bot },
  { href: '/dashboard' as const, key: 'dashboard', Icon: LayoutDashboard },
  { href: '/organization' as const, key: 'organization', Icon: Network },
  { href: '/workflows' as const, key: 'workflows', Icon: Workflow },
  { href: '/messages' as const, key: 'messages', Icon: MessagesSquare },
  { href: '/skills' as const, key: 'skills', Icon: Sparkles },
  { href: '/knowledge' as const, key: 'knowledge', Icon: BookOpen },
  // Step D batch-2 U4: theater is a flagship visualization (Phaser scene of
  // every agent's state) but used to be only reachable via direct URL —
  // demos and new users could never find it.
  { href: '/theater' as const, key: 'theater', Icon: Clapperboard },
  { href: '/settings' as const, key: 'settings', Icon: Settings },
] as const;

export function AppShell({ session, children }: { session: AppSession; children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');

  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r bg-secondary/40">
        <div className="flex h-12 items-center gap-2 border-b px-4">
          <Network className="size-4 text-primary" strokeWidth={1.75} />
          <span className="font-serif text-base tracking-tight">{tCommon('appName')}</span>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <ul className="space-y-0.5 px-2">
            {NAV.map(({ href, key, Icon }) => {
              const active = pathname === href || pathname.startsWith(href + '/');
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                      active
                        ? 'relative bg-background font-medium text-foreground before:absolute before:left-0 before:top-1.5 before:h-[calc(100%-12px)] before:w-[3px] before:rounded-r before:bg-primary'
                        : 'text-muted-foreground hover:bg-background hover:text-foreground'
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.75} />
                    {t(key)}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mx-3 my-4 rounded-md border bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">{t('pendingActions')}</span>
              <span className="pulse-orange inline-block h-2 w-2 rounded-full bg-primary" />
            </div>
            <p className="text-xs text-muted-foreground">{t('pendingActionsHint')}</p>
          </div>
        </nav>

        <div className="border-t p-3">
          <div className="flex items-center gap-2.5">
            <AgentAvatar employeeName={session.userName} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{session.userName}</div>
              <div className="truncate text-xs capitalize text-muted-foreground">{session.role}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TopBar */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b bg-background px-4">
          <div className="relative w-80">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.75}
            />
            <Input placeholder={t('searchPlaceholder')} className="h-9 pl-8 text-sm" />
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button variant="ghost" size="icon" aria-label={t('notifications')}>
              <Bell className="size-4" strokeWidth={1.75} />
            </Button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto">{children}</main>
      </div>

      {/* Global HITL point 6: surfaces agent-to-agent deadlocks */}
      <DeadlockWatcher />

      {/* Shown once per employee on their first login (localStorage-keyed). */}
      <FirstLoginOnboarding session={session} />
    </div>
  );
}
