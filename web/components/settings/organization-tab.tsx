'use client';

import Link from 'next/link';
import { ArrowUpRight, ClipboardList, Network } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

export function OrganizationTab({ orgName, orgSlug }: { orgName: string; orgSlug: string }) {
  const t = useTranslations('settings');
  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Network className="size-4 text-primary" strokeWidth={1.75} /> {t('organizationTitle')}
          </CardTitle>
          <p className="text-xs text-muted-foreground">{t('organizationSubtitle')}</p>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <KV k={t('orgName')} v={orgName} />
          <KV k={t('orgSlug')} v={orgSlug} />
        </CardContent>
      </Card>

      {/*
        IA-boundary card. Jobs §2 calls out that Departments live in two places
        (this settings tab + /organization org-chart) with two edit paths and
        no signal about which is canonical. We're keeping both — each has a
        clear job now:
          - /organization = structure (who reports to whom, visualization)
          - /settings/departments = attribute CRUD + batch operations
        This card makes that split explicit and gives a 1-click jump so the
        user never has to guess.
      */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Network className="size-4 text-primary" strokeWidth={1.75} /> {t('iaBoundaryTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border bg-background p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('iaBoundaryHere')}
              </div>
              <div className="mt-1 text-sm">{t('iaBoundaryHereBody')}</div>
            </div>
            <div className="rounded-md border bg-background p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('iaBoundaryChart')}
              </div>
              <div className="mt-1 text-sm">{t('iaBoundaryChartBody')}</div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button asChild variant="outline" size="sm">
              <Link href="/organization">
                {t('openOrgChart')} <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/*
        Audit log placeholder (W10 contract). Backend already writes audit rows
        via lib/audit.ts#logAction on every sensitive mutation (employee CRUD,
        skill edits, org save, etc.). The viewer UI is still V0.2 — showing
        this entry now tells admins "the trail exists and you'll get to read
        it soon" rather than leaving the multi-agent-collab platform silent
        about provenance.
      */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="size-4 text-primary" strokeWidth={1.75} /> {t('auditLogTitle')}
            <Badge variant="secondary" className="ml-auto text-[10px]">{t('comingSoon')}</Badge>
          </CardTitle>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <p className="text-sm text-muted-foreground">{t('auditLogBody')}</p>
        </CardContent>
      </Card>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b py-2 last:border-b-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-mono text-xs">{v}</span>
    </div>
  );
}
