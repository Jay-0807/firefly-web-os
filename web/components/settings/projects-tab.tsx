'use client';

import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Plus, Loader2, Archive, Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type ProjectStatus = 'planning' | 'active' | 'done' | 'archived';

type Project = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdAt: string;
  startAt: string | null;
  endAt: string | null;
};

export function ProjectsTab() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Project | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<Project[]>('/api/projects');
      setProjects(data);
    } catch (e) {
      toast.error(t('projectsTitle'), { description: tErr(humanizeError(e)) });
    } finally {
      setLoading(false);
    }
  }, [t, tErr]);

  useEffect(() => void load(), [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">{t('projectsTitle')}</h2>
          <p className="text-xs text-muted-foreground">{t('projectsSubtitle')}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" strokeWidth={1.75} /> {t('addProject')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> {tCommon('loading')}
        </div>
      ) : projects.length === 0 ? (
        <p className="rounded-md border bg-background p-6 text-center text-sm text-muted-foreground">
          {t('noProjects')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {projects.map((p) => (
            <Card key={p.id} className="cursor-pointer transition-colors hover:bg-secondary/60" onClick={() => setEditTarget(p)}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Briefcase className="size-4 text-primary" strokeWidth={1.75} />
                      <h3 className="truncate font-medium">{p.name}</h3>
                    </div>
                    {p.description ? (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.description}</p>
                    ) : null}
                  </div>
                  <Badge
                    variant={p.status === 'active' ? 'success' : p.status === 'planning' ? 'warning' : p.status === 'done' ? 'info' : 'secondary'}
                    className="capitalize"
                  >
                    {p.status}
                  </Badge>
                </div>
                <div className="mt-3 text-xs text-muted-foreground">{formatRelativeTime(p.createdAt)}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CreateDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => { setCreateOpen(false); void load(); }} />
      <EditDialog target={editTarget} onClose={(changed) => { setEditTarget(null); if (changed) void load(); }} />
    </div>
  );
}

function CreateDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: () => void }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.post('/api/projects', { name, description: description || undefined });
      setName('');
      setDescription('');
      onCreated();
    } catch (e) {
      toast.error(t('addProject'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('addProject')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('descriptionField')}><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tCommon('cancel')}</Button>
          <Button onClick={save} disabled={!name.trim() || saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('creating') : tCommon('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ target, onClose }: { target: Project | null; onClose: (changed: boolean) => void }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    if (target) {
      setName(target.name);
      setDescription(target.description ?? '');
      setStatus(target.status);
    }
  }, [target]);

  if (!target) return null;

  async function save() {
    if (!target) return;
    setSaving(true);
    try {
      await api.patch(`/api/projects/${target.id}`, { name, description: description || null, status });
      onClose(true);
    } catch (e) {
      toast.error(tCommon('save'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

  async function archive() {
    if (!target || archiving) return;
    setArchiving(true);
    try {
      await api.delete(`/api/projects/${target.id}`);
      toast.success(t('archiveSuccess'));
      onClose(true);
    } catch (e) {
      toast.error(t('archiveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setArchiving(false);
      setConfirmArchiveOpen(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose(false)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tCommon('edit')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('descriptionField')}><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <Field label={t('status')}>
            <div className="flex flex-wrap gap-1.5">
              {(['planning', 'active', 'done'] as const).map((s) => (
                <Button key={s} type="button" size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)} className="capitalize">
                  {s === 'planning' ? t('statusPlanning') : s === 'active' ? t('statusActive') : t('statusDone')}
                </Button>
              ))}
            </div>
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => setConfirmArchiveOpen(true)}
            disabled={archiving}
          >
            <Archive className="size-3.5" strokeWidth={1.75} /> {archiving ? tCommon('archiving') : tCommon('archive')}
          </Button>
          <Button variant="outline" onClick={() => onClose(false)}>{tCommon('close')}</Button>
          <Button onClick={save} disabled={saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : tCommon('save')}
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmArchiveOpen}
          onOpenChange={setConfirmArchiveOpen}
          title={t('archiveProjectTitle')}
          description={t('archiveProjectBody', { name: target.name })}
          confirmLabel={tCommon('archive')}
          cancelLabel={tCommon('cancel')}
          destructive
          onConfirm={archive}
        />
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}
