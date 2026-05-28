'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Workflow as WorkflowIcon, FileText, Loader2, Search, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatRelativeTime } from '@/lib/utils';
import { SopGenerationWizard } from '@/components/workflows/sop-generation-wizard';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';

type Sop = {
  id: string;
  name: string;
  description: string | null;
  version: number;
  status: 'draft' | 'published' | 'archived';
  graph: SopGraph;
  createdAt: string;
  publishedAt: string | null;
};

type StatusFilter = 'all' | 'draft' | 'published' | 'archived';

export default function WorkflowsPage() {
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const [sops, setSops] = useState<Sop[]>([]);
  const [loading, setLoading] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<Sop[]>('/api/sops');
      setSops(data);
    } catch {
      /* keep last good list */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const visible = useMemo(() => {
    let out = sops;
    if (statusFilter !== 'all') {
      out = out.filter((s) => s.status === statusFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      out = out.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.description ?? '').toLowerCase().includes(q)
      );
    }
    return out;
  }, [sops, statusFilter, search]);

  const counts = useMemo(() => {
    return {
      all: sops.length,
      draft: sops.filter((s) => s.status === 'draft').length,
      published: sops.filter((s) => s.status === 'published').length,
      archived: sops.filter((s) => s.status === 'archived').length,
    };
  }, [sops]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button onClick={() => setWizardOpen(true)}>
          <Sparkles className="size-4" strokeWidth={1.75} />
          {t('newSop')}
        </Button>
      </header>

      {/* Filter / search bar */}
      <div className="flex shrink-0 items-center gap-3 border-b bg-card/50 px-6 py-3">
        <div className="relative max-w-sm flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.75}
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-1">
          {(['all', 'draft', 'published', 'archived'] as StatusFilter[]).map((s) => {
            const isActive = statusFilter === s;
            const labelKey =
              s === 'all'
                ? 'filterAll'
                : s === 'draft'
                  ? 'filterDraft'
                  : s === 'published'
                    ? 'filterPublished'
                    : 'filterArchived';
            return (
              <Button
                key={s}
                variant={isActive ? 'default' : 'ghost'}
                size="sm"
                className={cn('h-7 text-xs', !isActive && 'text-muted-foreground')}
                onClick={() => setStatusFilter(s)}
              >
                {t(labelKey)}
                <span className={cn('ml-1.5 text-[10px]', isActive ? 'text-primary-foreground/70' : 'text-muted-foreground/70')}>
                  {counts[s]}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> {tCommon('loading')}
          </div>
        ) : visible.length === 0 ? (
          sops.length === 0 ? (
            <EmptyState onCreate={() => setWizardOpen(true)} />
          ) : (
            <NoMatchState />
          )
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((s) => (
              <SopCard key={s.id} sop={s} />
            ))}
          </div>
        )}
      </div>

      <SopGenerationWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        onCreated={() => {
          // Wizard navigates to /workflows/[id], but reload here too in case
          // user comes back via the breadcrumb.
          void load();
        }}
      />
    </div>
  );
}

function SopCard({ sop }: { sop: Sop }) {
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const nodeCount = sop.graph?.nodes?.length ?? 0;
  // Treat "only start + end" as no real content — gives the user a clearer
  // signal of whether this SOP is actually built out.
  const isStub = nodeCount <= 2;

  return (
    <Link href={{ pathname: `/workflows/${sop.id}` }}>
      <Card className="group relative cursor-pointer transition-colors hover:border-primary/40 hover:bg-secondary/40">
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <WorkflowIcon className="size-4 text-primary" strokeWidth={1.75} />
                <h3 className="truncate font-medium">{sop.name}</h3>
              </div>
              {sop.description ? (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{sop.description}</p>
              ) : (
                <p className="mt-1 text-xs italic text-muted-foreground/60">{t('cardNoDescription')}</p>
              )}
            </div>
            <Badge
              variant={
                sop.status === 'published' ? 'success' : sop.status === 'draft' ? 'warning' : 'secondary'
              }
              className="capitalize"
            >
              {sop.status === 'draft' ? tCommon('draft') : sop.status === 'archived' ? tCommon('archived') : tCommon('active')}
            </Badge>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className={cn(isStub && 'italic text-muted-foreground/60')}>
                {isStub ? t('cardStub') : t('cardNodes', { count: nodeCount })}
              </span>
              <span>·</span>
              <span>v{sop.version}</span>
            </span>
            <span>
              {sop.publishedAt
                ? t('publishedAt', { time: formatRelativeTime(sop.publishedAt) })
                : t('createdAt', { time: formatRelativeTime(sop.createdAt) })}
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const t = useTranslations('workflows');
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-center text-sm text-muted-foreground">
      <FileText className="size-8 text-primary" strokeWidth={1.5} />
      <p className="font-medium text-foreground">{t('emptyTitle')}</p>
      <p className="max-w-md text-xs">{t('emptyBody')}</p>
      <Button onClick={onCreate} className="mt-2">
        <Sparkles className="size-4" strokeWidth={1.75} /> {t('emptyCreate')}
      </Button>
    </div>
  );
}

function NoMatchState() {
  const t = useTranslations('workflows');
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-sm text-muted-foreground">
      <Search className="size-6 text-muted-foreground" strokeWidth={1.5} />
      <p>{t('noMatchTitle')}</p>
      <p className="text-xs">{t('noMatchHint')}</p>
    </div>
  );
}

