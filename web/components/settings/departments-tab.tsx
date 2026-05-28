'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Loader2, Trash2, Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type Department = {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
};

export function DepartmentsTab() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Department | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<Department[]>('/api/departments');
      setDepartments(data);
    } catch (e) {
      toast.error(t('departmentsTitle'), { description: tErr(humanizeError(e)) });
    } finally {
      setLoading(false);
    }
  }, [t, tErr]);

  useEffect(() => void load(), [load]);

  const byParent = new Map<string | null, Department[]>();
  for (const d of departments) {
    const k = d.parentId ?? null;
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k)!.push(d);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">{t('departmentsTitle')}</h2>
          <p className="text-xs text-muted-foreground">{t('departmentsSubtitle')}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" strokeWidth={1.75} /> {t('addDepartment')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> {tCommon('loading')}
        </div>
      ) : departments.length === 0 ? (
        <p className="rounded-md border bg-background p-6 text-center text-sm text-muted-foreground">
          {t('noDepartments')}
        </p>
      ) : (
        <div className="space-y-2">
          <DeptTree
            departments={byParent.get(null) ?? []}
            byParent={byParent}
            depth={0}
            onEdit={setEditTarget}
          />
        </div>
      )}

      <CreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        departments={departments}
        onCreated={() => { setCreateOpen(false); void load(); }}
      />
      <EditDialog
        target={editTarget}
        departments={departments}
        onClose={(changed) => { setEditTarget(null); if (changed) void load(); }}
      />
    </div>
  );
}

function DeptTree({
  departments,
  byParent,
  depth,
  onEdit,
}: {
  departments: Department[];
  byParent: Map<string | null, Department[]>;
  depth: number;
  onEdit: (d: Department) => void;
}) {
  return (
    <ul className="space-y-1">
      {departments.map((d) => (
        <li key={d.id}>
          <Card
            className={cn('cursor-pointer transition-colors hover:bg-secondary/60')}
            style={{ marginLeft: depth * 20 }}
            onClick={() => onEdit(d)}
          >
            <CardContent className="flex items-center gap-3 p-3">
              <Building2 className="size-4 text-primary" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{d.name}</div>
                {d.description ? (
                  <div className="truncate text-xs text-muted-foreground">{d.description}</div>
                ) : null}
              </div>
            </CardContent>
          </Card>
          {byParent.get(d.id)?.length ? (
            <DeptTree
              departments={byParent.get(d.id) ?? []}
              byParent={byParent}
              depth={depth + 1}
              onEdit={onEdit}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function CreateDialog({
  open,
  onOpenChange,
  departments,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  departments: Department[];
  onCreated: () => void;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.post('/api/departments', { name, description: description || undefined, parentId });
      setName('');
      setDescription('');
      setParentId(null);
      onCreated();
    } catch (e) {
      toast.error(t('addDepartment'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('addDepartment')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('descriptionField')}><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <Field label={t('parentOptional')}>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={parentId ?? ''}
              onChange={(e) => setParentId(e.target.value || null)}
            >
              <option value="">{t('parentRoot')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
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

function EditDialog({
  target,
  departments,
  onClose,
}: {
  target: Department | null;
  departments: Department[];
  onClose: (changed: boolean) => void;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (target) {
      setName(target.name);
      setDescription(target.description ?? '');
      setParentId(target.parentId);
    }
  }, [target]);

  if (!target) return null;

  async function save() {
    if (!target) return;
    setSaving(true);
    try {
      await api.patch(`/api/departments/${target.id}`, { name, description: description || null, parentId });
      onClose(true);
    } catch (e) {
      toast.error(tCommon('save'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  async function remove() {
    if (!target || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/api/departments/${target.id}`);
      toast.success(t('deleteSuccess'));
      onClose(true);
    } catch (e) {
      toast.error(t('deleteError'), { description: tErr(humanizeError(e)) });
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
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
          <Field label={t('parent')}>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={parentId ?? ''}
              onChange={(e) => setParentId(e.target.value || null)}
            >
              <option value="">{t('parentRoot')}</option>
              {departments.filter((d) => d.id !== target.id).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={deleting}
          >
            <Trash2 className="size-3.5" strokeWidth={1.75} /> {deleting ? tCommon('deleting') : tCommon('delete')}
          </Button>
          <Button variant="outline" onClick={() => onClose(false)}>{tCommon('close')}</Button>
          <Button onClick={save} disabled={saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : tCommon('save')}
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title={t('deleteDeptTitle')}
          description={t('deleteDeptBody', { name: target.name })}
          confirmLabel={tCommon('delete')}
          cancelLabel={tCommon('cancel')}
          destructive
          onConfirm={remove}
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
