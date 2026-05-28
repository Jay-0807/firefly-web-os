'use client';

import { CheckCircle2, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

/** Kept for backwards compatibility — no longer rendered. */
export type CredentialRow = {
  employeeName: string;
  email: string;
  password?: string;
  status: 'created' | 'bound' | 'no_login' | 'error';
  error?: string;
};

/**
 * Step 3 of the import flow — POST-DRIFT (2026-04-24).
 *
 * Previously this rendered a one-shot credential table because the import
 * step itself wrote to the DB. Per ideation §6 the credential view has moved
 * to the org-chart drawer, and this screen is now a simple confirmation
 * that the draft has been stashed in localStorage. The user must navigate
 * to /organization and click "Save" to actually create accounts.
 */
export function ImportDone({
  stashedCounts,
  onGoOrganization,
  onImportMore,
}: {
  stashedCounts: { departments: number; employees: number };
  onGoOrganization: () => void;
  onImportMore: () => void;
}) {
  const t = useTranslations('organization');

  return (
    <div className="mt-6 space-y-5">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">{t('importStashedTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('importStashedBody')}</p>
      </div>

      <Card>
        <CardContent className="flex items-center gap-3 p-4">
          <CheckCircle2 className="size-5 text-[color:var(--color-accent-green)]" strokeWidth={1.75} />
          <div className="flex-1 text-sm">
            <div className="font-medium">{t('draftBanner')}</div>
            <div className="text-xs text-muted-foreground">
              {t('doneDepartments', { count: stashedCounts.departments })} ·{' '}
              {t('doneEmployees', { count: stashedCounts.employees })}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={onImportMore}>
          {t('importMore')}
        </Button>
        <Button onClick={onGoOrganization} className="gap-1">
          {t('goOrganizationSave')}
          <ArrowRight className="size-3.5" strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}
