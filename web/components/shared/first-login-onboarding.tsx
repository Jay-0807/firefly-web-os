'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, Sparkles, Shield, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { AppSession } from '@/lib/session';

/**
 * Greet a newly-provisioned employee the first time they land in the app.
 * Introduces the three concepts they need: their agent, its skills, and the
 * representation boundary. Dismissal is persisted in localStorage per
 * employeeId so re-logging from the same browser doesn't re-show it. We do
 * not persist server-side: if the user clears storage they see it again,
 * which we think is acceptable for MVP.
 */
export function FirstLoginOnboarding({ session }: { session: AppSession }) {
  const t = useTranslations('onboarding');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const key = `onm.onboarding.seen.${session.employeeId}`;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(key) === '1') return;
    setOpen(true);
  }, [session.employeeId]);

  const dismiss = () => {
    const key = `onm.onboarding.seen.${session.employeeId}`;
    window.localStorage.setItem(key, '1');
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : dismiss())}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="size-5 text-primary" strokeWidth={1.75} />
            {t('title', { name: session.userName.split(' ')[0] })}
          </DialogTitle>
          <DialogDescription>{t('subtitle')}</DialogDescription>
        </DialogHeader>

        <ul className="space-y-3 text-sm">
          <OnboardStep
            Icon={Bot}
            title={t('step1Title')}
            body={t('step1Body')}
          />
          <OnboardStep
            Icon={Sparkles}
            title={t('step2Title')}
            body={t('step2Body')}
          />
          <OnboardStep
            Icon={Shield}
            title={t('step3Title')}
            body={t('step3Body')}
          />
        </ul>

        <DialogFooter>
          <Button variant="ghost" onClick={dismiss}>
            {t('later')}
          </Button>
          <Button asChild onClick={dismiss}>
            <Link href="/my-agent">
              {t('goToAgent')} <ArrowRight className="size-4" strokeWidth={1.75} />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OnboardStep({
  Icon,
  title,
  body,
}: {
  Icon: React.ElementType;
  title: string;
  body: string;
}) {
  return (
    <li className="flex items-start gap-3 rounded-md border bg-background p-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{title}</div>
        <p className="mt-0.5 text-xs text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}
