'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Plus, Loader2, Save, Trash2, Play, Users, AlertCircle, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { MarkdownPreview } from '@/components/skills/markdown-preview';
import { SkillRunPanel } from '@/components/skills/skill-run-panel';
import { SkillVersionsPanel } from '@/components/skills/skill-versions-panel';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type AssignedAgent = { id: string; name: string; enabled: boolean };

type Skill = {
  id: string;
  name: string;
  description: string | null;
  source: 'public' | 'company' | 'personal';
  version: number;
  body: string;
  createdAt: string;
  // Enriched fields from GET /api/skills (Jobs critique §3 P1 #4 + P1 #5).
  agentCount?: number;
  overriddenBy?: { id: string; source: 'public' | 'company' | 'personal' } | null;
};

type SkillDetail = Skill & { assignedAgents?: AssignedAgent[] };

type SourceFilter = 'all' | 'company' | 'personal' | 'public';
type BucketTab = 'workspace' | 'library';

const SLUG_RE = /^[a-z][a-z0-9-]*$/;

// Jobs critique §3 P1 #5 — badge colour reflects override status (e.g. a
// company skill that has been overridden by a personal one gets a "muted"
// neutral badge so the user sees it's been shadowed).  The *source* alone
// no longer drives colour — that was the whole "why is personal = warning
// yellow" complaint.
function sourceBadge(
  source: Skill['source'],
  overridden: boolean
): { variant: 'default' | 'info' | 'secondary' | 'outline'; label: 'public' | 'company' | 'personal' } {
  if (overridden) return { variant: 'secondary', label: source };
  switch (source) {
    case 'personal':
      return { variant: 'default', label: 'personal' };
    case 'company':
      return { variant: 'info', label: 'company' };
    case 'public':
    default:
      return { variant: 'outline', label: 'public' };
  }
}

export default function SkillsPage() {
  const t = useTranslations('skills');
  const [skills, setSkills] = useState<Skill[]>([]);
  const [bucket, setBucket] = useState<BucketTab>('workspace');
  const [workspaceFilter, setWorkspaceFilter] = useState<'all' | 'personal' | 'company'>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Skill | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const tErr = useTranslations('errors');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // We pull *all* skills once and split them client-side into buckets.
      // Saves a round-trip when the user flips between tabs and means the
      // override computation (done server-side) has visibility across all
      // sources at once.
      const data = await api.get<Skill[]>('/api/skills');
      setSkills(data);
    } catch (e) {
      setLoadError(tErr(humanizeError(e)));
    } finally {
      setLoading(false);
    }
  }, [tErr]);

  useEffect(() => void load(), [load]);

  const visible = useMemo(() => {
    if (bucket === 'library') return skills.filter((s) => s.source === 'public');
    // workspace: personal + company (editable scopes)
    return skills.filter((s) => {
      if (s.source === 'public') return false;
      if (workspaceFilter === 'all') return true;
      return s.source === workspaceFilter;
    });
  }, [skills, bucket, workspaceFilter]);

  // Name collision set, keyed on source.  Used by the create dialog so it
  // can red-flag duplicates the moment the user stops typing, without
  // needing an extra round-trip (the list is already in memory).
  const namesBySource = useMemo(() => {
    const out: Record<'personal' | 'company', Set<string>> = { personal: new Set(), company: new Set() };
    for (const s of skills) {
      if (s.source === 'personal' || s.source === 'company') {
        out[s.source].add(s.name);
      }
    }
    return out;
  }, [skills]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" strokeWidth={1.75} /> {t('newSkill')}
        </Button>
      </header>

      {/* Jobs critique §2 P1 — 2-level grouping.  Bucket (Workspace vs
          Library) is the primary axis; inside Workspace we still allow
          filtering by scope.  Library is deliberately a leaf: it's the
          read-only public set, no sub-filter needed. */}
      <div className="flex flex-wrap items-center gap-3 border-b bg-card/60 px-4 py-2">
        <div className="flex items-center gap-1" role="tablist" aria-label={t('bucketGroupLabel')}>
          {(['workspace', 'library'] as BucketTab[]).map((b) => (
            <Button
              key={b}
              variant="ghost"
              size="sm"
              role="tab"
              aria-selected={bucket === b}
              onClick={() => setBucket(b)}
              className={cn(
                'h-7 text-xs',
                bucket === b ? 'bg-secondary text-foreground' : 'text-muted-foreground'
              )}
            >
              {b === 'workspace' ? t('bucketWorkspace') : t('bucketLibrary')}
              <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {b === 'workspace'
                  ? skills.filter((s) => s.source !== 'public').length
                  : skills.filter((s) => s.source === 'public').length}
              </span>
            </Button>
          ))}
        </div>
        {bucket === 'workspace' ? (
          <>
            <div className="h-4 w-px bg-border" />
            <div className="flex items-center gap-1">
              {(['all', 'personal', 'company'] as const).map((f) => (
                <Button
                  key={f}
                  variant="ghost"
                  size="sm"
                  onClick={() => setWorkspaceFilter(f)}
                  className={cn(
                    'h-7 text-xs capitalize',
                    workspaceFilter === f ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {t(`tab${f.charAt(0).toUpperCase() + f.slice(1)}` as 'tabAll' | 'tabPersonal' | 'tabCompany')}
                </Button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <Loader className="mx-auto" />
        ) : loadError ? (
          <div className="mx-auto max-w-md rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t('loadError')}</p>
                <p className="mt-1 text-xs opacity-90 break-words">{loadError}</p>
                <Button size="sm" variant="outline" className="mt-2" onClick={() => void load()}>
                  {t('retry')}
                </Button>
              </div>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <EmptyState bucket={bucket} onCreate={() => setCreateOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((s) => (
              <SkillCard
                key={s.id}
                skill={s}
                onClick={() => {
                  setSelected(s);
                  setEditOpen(true);
                }}
              />
            ))}
          </div>
        )}
      </div>

      <SkillCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false);
          void load();
        }}
        existingNames={namesBySource}
      />
      <SkillEditDialog
        open={editOpen}
        skill={selected}
        onOpenChange={(v) => {
          setEditOpen(v);
          if (!v) setSelected(null);
        }}
        onSaved={() => {
          setEditOpen(false);
          setSelected(null);
          void load();
        }}
        onDeleted={() => {
          setEditOpen(false);
          setSelected(null);
          void load();
        }}
      />
    </div>
  );
}

function SkillCard({ skill, onClick }: { skill: Skill; onClick: () => void }) {
  const t = useTranslations('skills');
  const overridden = !!skill.overriddenBy;
  const badge = sourceBadge(skill.source, overridden);
  return (
    <Card
      className={cn(
        'cursor-pointer transition-colors hover:bg-secondary/60',
        overridden && 'opacity-70'
      )}
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" strokeWidth={1.75} />
              <h3 className="truncate font-medium">{skill.name}</h3>
            </div>
            {skill.description ? (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{skill.description}</p>
            ) : null}
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge variant={badge.variant} className="capitalize">
              {t(`tab${badge.label.charAt(0).toUpperCase() + badge.label.slice(1)}` as 'tabPublic' | 'tabCompany' | 'tabPersonal')}
            </Badge>
            <span className="text-xs text-muted-foreground">v{skill.version}</span>
          </div>
        </div>
        {overridden ? (
          <div className="mt-3 flex items-center gap-1.5 rounded border border-amber-300/50 bg-amber-50/50 px-2 py-1 text-[11px] text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200">
            <ShieldAlert className="size-3 shrink-0" strokeWidth={1.75} />
            <span>
              {t('overriddenBy', {
                source: skill.overriddenBy!.source,
              })}
            </span>
          </div>
        ) : null}
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users className="size-3" strokeWidth={1.75} />
            {t('agentsUsing', { count: skill.agentCount ?? 0 })}
          </span>
          <span>{formatRelativeTime(skill.createdAt)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Loader({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-20 text-sm text-muted-foreground', className)}>
      <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
    </div>
  );
}

function EmptyState({
  onCreate,
  bucket,
}: {
  onCreate: () => void;
  bucket: BucketTab;
}) {
  const t = useTranslations('skills');
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-center text-sm text-muted-foreground">
      <Sparkles className="size-8 text-primary" strokeWidth={1.5} />
      <p className="font-medium text-foreground">
        {bucket === 'library' ? t('emptyLibraryTitle') : t('emptyTitle')}
      </p>
      <p className="max-w-md text-xs">
        {bucket === 'library' ? t('emptyLibraryBody') : t('emptyBody')}
      </p>
      {bucket === 'workspace' ? (
        <Button onClick={onCreate} className="mt-2">
          <Plus className="size-4" strokeWidth={1.75} /> {t('emptyCreate')}
        </Button>
      ) : null}
    </div>
  );
}

function SkillCreateDialog({
  open,
  onOpenChange,
  onCreated,
  existingNames,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: () => void;
  existingNames: Record<'personal' | 'company', Set<string>>;
}) {
  const t = useTranslations('skills');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState<'company' | 'personal'>('company');
  const [body, setBody] = useState('# Skill instructions\n\n');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Reset local state whenever the dialog opens fresh.
  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setBody('# Skill instructions\n\n');
      setSource('company');
      setSaveError(null);
    }
  }, [open]);

  const nameIssue = useMemo(() => {
    if (name === '') return null;
    if (!SLUG_RE.test(name)) return t('nameSlugError');
    if (existingNames[source].has(name)) return t('nameDuplicateError', { source });
    return null;
  }, [name, source, existingNames, t]);

  async function save() {
    if (!name.trim() || !body.trim() || nameIssue) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.post('/api/skills', { name, description: description || undefined, source, body });
      onCreated();
    } catch (e) {
      setSaveError(tErr(humanizeError(e)));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('newSkill')}</DialogTitle>
          <DialogDescription>{t('newDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')} error={nameIssue}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              className={cn(nameIssue && 'border-destructive focus-visible:ring-destructive')}
            />
          </Field>
          <Field label={t('description')}>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('descriptionPlaceholder')}
            />
          </Field>
          <Field label={t('scope')}>
            <div className="flex gap-1.5">
              {(['company', 'personal'] as const).map((v) => (
                <Button
                  key={v}
                  type="button"
                  variant={source === v ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSource(v)}
                  className="capitalize"
                >
                  {t(`tab${v.charAt(0).toUpperCase() + v.slice(1)}` as 'tabCompany' | 'tabPersonal')}
                </Button>
              ))}
            </div>
          </Field>
          <Field label={t('body')}>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full resize-none rounded-md border bg-background p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>
        </div>
        {saveError ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="break-words">{saveError}</span>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('cancel')}
          </Button>
          <Button
            onClick={save}
            disabled={!name.trim() || !body.trim() || !!nameIssue || saving}
          >
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : t('createBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SkillEditDialog({
  open,
  skill,
  onOpenChange,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  skill: Skill | null;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('skills');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [tab, setTab] = useState<'edit' | 'preview' | 'run' | 'versions'>('edit');
  const [detail, setDetail] = useState<SkillDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Step D batch-2 R1 (P6 follow-up): the list endpoint ships body='' for
  // perf, so we hydrate the textarea from the detail fetch async. If the
  // user starts typing before detail returns (typical 100-500ms), we must
  // NOT overwrite their input. This ref tracks whether the user has touched
  // the body since the dialog opened; the detail handler reads it before
  // calling setBody().
  const userEditedBodyRef = useRef(false);

  // Fetch the full detail (assignedAgents) when a skill is selected.  We
  // need this for the delete warning and for the Run panel's dirty-state
  // decision (run reads the *saved* body, not the textarea).
  useEffect(() => {
    if (!skill) return;
    setDetail(null);
    setDetailError(null);
    let cancelled = false;
    void api
      .get<SkillDetail>(`/api/skills/${skill.id}`)
      .then((data) => {
        if (cancelled) return;
        // Step D batch-2 P6: list endpoint no longer ships body (perf), so
        // hydrate the textarea from the detail response once it lands.
        // R1 follow-up: don't clobber user input that arrived while the
        // detail was in flight.
        setDetail(data);
        if (typeof data.body === 'string' && !userEditedBodyRef.current) {
          setBody(data.body);
        }
      })
      .catch((e) => {
        if (!cancelled) setDetailError(tErr(humanizeError(e)));
      });
    return () => {
      cancelled = true;
    };
  }, [skill, reloadKey, tErr]);

  useEffect(() => {
    if (skill) {
      setName(skill.name);
      setDescription(skill.description ?? '');
      setBody(skill.body);
      setTab('edit');
      // R1 follow-up: each time a different skill row is opened, reset the
      // "user has typed" flag so the next detail fetch can hydrate.
      userEditedBodyRef.current = false;
    }
  }, [skill, reloadKey]);

  if (!skill) return null;
  const readOnly = skill.source === 'public';

  // Step D batch-2 P6: dirty check uses detail.body (the source of truth)
  // instead of skill.body — the list response now ships body as ''.
  const dirty =
    skill.name !== name ||
    (skill.description ?? '') !== description ||
    (detail ? detail.body !== body : false);
  const nameIssue = !SLUG_RE.test(name) ? t('nameSlugError') : null;

  async function save() {
    if (!skill || saving || nameIssue) return;
    setSaving(true);
    try {
      await api.patch(`/api/skills/${skill.id}`, { name, description: description || null, body });
      toast.success(t('saveSuccess'));
      onSaved();
    } catch (e) {
      toast.error(t('saveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!skill || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/api/skills/${skill.id}`);
      toast.success(t('deleteSuccess'));
      onDeleted();
    } catch (e) {
      toast.error(t('deleteError'), { description: tErr(humanizeError(e)) });
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  const activeAssigned = (detail?.assignedAgents ?? []).filter((a) => a.enabled);
  const affectedCount = activeAssigned.length;
  const affectedNamesPreview = activeAssigned.slice(0, 3).map((a) => a.name).join(', ');
  const moreCount = Math.max(0, affectedCount - 3);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" strokeWidth={1.75} />
            {readOnly ? t('viewSkill') : t('editSkill')}
          </DialogTitle>
          <DialogDescription>
            <Badge variant="outline" className="capitalize">
              {skill.source === 'company' ? t('tabCompany') : skill.source === 'personal' ? t('tabPersonal') : t('tabPublic')}
            </Badge>{' '}
            · v{skill.version} · {t('agentsUsing', { count: detail?.assignedAgents?.filter((a) => a.enabled).length ?? skill.agentCount ?? 0 })}
            {readOnly ? t('readonly') : ''}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="w-full">
          <TabsList className="mb-2 w-full justify-start">
            <TabsTrigger value="edit">{t('tabEdit')}</TabsTrigger>
            <TabsTrigger value="preview">{t('tabPreview')}</TabsTrigger>
            <TabsTrigger value="run" disabled={readOnly && !skill}>
              {t('tabRun')}
            </TabsTrigger>
            <TabsTrigger value="versions">{t('tabVersions')}</TabsTrigger>
          </TabsList>

          <TabsContent value="edit" className="space-y-3">
            <Field label={t('name')} error={!readOnly ? nameIssue : null}>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={readOnly}
                className={cn(!readOnly && nameIssue && 'border-destructive focus-visible:ring-destructive')}
              />
            </Field>
            <Field label={t('description')}>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} />
            </Field>
            <Field label={t('body')}>
              <textarea
                rows={12}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  // R1 follow-up: lock detail-fetch from overwriting once the
                  // user has touched the textarea.
                  userEditedBodyRef.current = true;
                }}
                readOnly={readOnly}
                className="w-full resize-none rounded-md border bg-background p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              />
            </Field>
          </TabsContent>

          <TabsContent value="preview">
            <div className="max-h-[400px] overflow-auto rounded-md border bg-card p-4">
              <MarkdownPreview source={body} />
            </div>
          </TabsContent>

          <TabsContent value="run">
            <SkillRunPanel
              skillId={skill.id}
              disabledReason={dirty ? t('runDirtyBlocked') : null}
            />
          </TabsContent>

          <TabsContent value="versions">
            <SkillVersionsPanel
              skillId={skill.id}
              readOnly={readOnly}
              onReverted={() => {
                setReloadKey((k) => k + 1);
                onSaved();
              }}
            />
          </TabsContent>
        </Tabs>

        {detailError ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span>{detailError}</span>
          </div>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          {!readOnly ? (
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={deleting}
              className="text-destructive"
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} /> {deleting ? tCommon('deleting') : tCommon('delete')}
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('close')}
          </Button>
          {!readOnly && tab !== 'run' ? (
            <Button
              variant="outline"
              onClick={() => setTab('run')}
              title={t('runFooterHint')}
            >
              <Play className="size-3.5" strokeWidth={1.75} /> {t('runButton')}
            </Button>
          ) : null}
          {!readOnly ? (
            <Button onClick={save} disabled={saving || !!nameIssue}>
              <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : tCommon('save')}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={t('deleteTitle')}
        description={
          affectedCount === 0
            ? t('deleteBodyNoAgents', { name: skill.name })
            : t('deleteBodyWithAgents', {
                name: skill.name,
                count: affectedCount,
                agents: affectedNamesPreview,
                more: moreCount,
              })
        }
        confirmLabel={tCommon('delete')}
        cancelLabel={tCommon('cancel')}
        destructive
        onConfirm={remove}
      />
    </Dialog>
  );
}

function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: React.ReactNode;
  error?: string | null;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
