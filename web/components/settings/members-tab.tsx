'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Plus, Save, ShieldAlert, UserMinus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type Role = 'owner' | 'admin' | 'manager' | 'employee' | 'auditor';

type Employee = {
  id: string;
  name: string;
  email: string;
  title: string | null;
  avatarUrl: string | null;
  role: Role;
  status: 'active' | 'archived';
  createdAt: string;
};

const ROLES: Role[] = ['owner', 'admin', 'manager', 'employee', 'auditor'];

export function MembersTab() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [members, setMembers] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Employee | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<Employee[]>('/api/employees');
      setMembers(data);
    } catch (e) {
      toast.error(t('membersTitle'), { description: tErr(humanizeError(e)) });
    } finally {
      setLoading(false);
    }
  }, [t, tErr]);

  useEffect(() => void load(), [load]);

  const active = members.filter((m) => m.status === 'active');
  const archived = members.filter((m) => m.status === 'archived');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">{t('membersTitle')}</h2>
          <p className="text-xs text-muted-foreground">
            {t('membersSubtitle', { active: active.length, archived: archived.length })}
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" strokeWidth={1.75} /> {t('addMember')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> {tCommon('loading')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {active.map((m) => (
            <Card key={m.id} className="cursor-pointer transition-colors hover:bg-secondary/60" onClick={() => setEditTarget(m)}>
              <CardContent className="flex items-center gap-3 p-3">
                <AgentAvatar employeeName={m.name} employeeAvatarUrl={m.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{m.name}</span>
                    <Badge variant="outline" className="capitalize">{m.role}</Badge>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {m.title ?? '—'} · {m.email}
                  </div>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{formatRelativeTime(m.createdAt)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {archived.length > 0 ? (
        <div className="mt-6">
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('archivedSection')}</h3>
          <ul className="space-y-1">
            {archived.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm opacity-70">
                <UserMinus className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                <span className="flex-1 truncate">{m.name}</span>
                <span className="text-xs text-muted-foreground">{m.email}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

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
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<Role>('employee');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim() || !email.trim()) return;
    setSaving(true);
    try {
      await api.post('/api/employees', { name, email, title: title || undefined, role });
      setName('');
      setEmail('');
      setTitle('');
      setRole('employee');
      onCreated();
    } catch (e) {
      toast.error(t('memberSaveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('addMember')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('email')}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={t('titleField')}><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={t('role')}>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((r) => (
                <Button key={r} type="button" size="sm" variant={role === r ? 'default' : 'outline'} onClick={() => setRole(r)} className="capitalize">
                  {r}
                </Button>
              ))}
            </div>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tCommon('cancel')}</Button>
          <Button onClick={save} disabled={!name.trim() || !email.trim() || saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('creating') : tCommon('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ target, onClose }: { target: Employee | null; onClose: (changed: boolean) => void }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<Role>('employee');
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetResult, setResetResult] = useState<{ password: string; email: string } | null>(null);

  useEffect(() => {
    if (target) {
      setName(target.name);
      setTitle(target.title ?? '');
      setRole(target.role);
      setResetResult(null);
    }
  }, [target]);

  // Jobs §3 P1 #6: role-change buttons used to look like toggles (instant-save
  // visual), but the actual commit only happens on "Save". Unify the mental
  // model by computing a dirty flag over all editable fields — role changes
  // now share the same "batch save" contract as name/title, and the Save
  // button only lights up when something is actually pending.
  const dirty =
    !!target &&
    (name !== target.name ||
      (title || '') !== (target.title ?? '') ||
      role !== target.role);

  if (!target) return null;

  async function save() {
    if (!target || !dirty || saving) return;
    setSaving(true);
    try {
      await api.patch(`/api/employees/${target.id}`, { name, title: title || null, role });
      toast.success(t('memberSaveSuccess'));
      onClose(true);
    } catch (e) {
      toast.error(t('memberSaveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  async function archive() {
    if (!target || archiving) return;
    setArchiving(true);
    try {
      await api.delete(`/api/employees/${target.id}`);
      toast.success(t('archiveSuccess'));
      onClose(true);
    } catch (e) {
      toast.error(t('archiveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setArchiving(false);
      setConfirmArchiveOpen(false);
    }
  }

  async function resetPassword() {
    if (!target || resetting) return;
    setResetting(true);
    try {
      const data = await api.post<{ password: string; email: string }>(
        `/api/employees/${target.id}/reset-password`,
      );
      // Keep dialog open so admin can copy the new password before it's gone.
      setResetResult(data);
      toast.success(t('resetPasswordSuccess'));
    } catch (e) {
      toast.error(t('resetPasswordError'), { description: tErr(humanizeError(e)) });
    } finally {
      setResetting(false);
      setConfirmResetOpen(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose(false)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tCommon('edit')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label={t('name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('email')}><Input value={target.email} disabled /></Field>
          <Field label={t('titleField')}><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={t('role')}>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((r) => (
                <Button key={r} type="button" size="sm" variant={role === r ? 'default' : 'outline'} onClick={() => setRole(r)} className="capitalize">
                  {r}
                </Button>
              ))}
            </div>
            {dirty && role !== target.role ? (
              <p className="text-xs text-muted-foreground">{t('roleSaveHint')}</p>
            ) : null}
          </Field>
        </div>

        {/*
          Jobs §5 P1: destructive + "unusual" actions were previously sharing
          a Footer with Save/Close. Split them into an explicit Danger Zone
          so the visual weight matches the consequence. Reset-password is
          here too — it invalidates the member's current sessions, so while
          not "destructive" it's also not a routine field edit.
        */}
        <Separator className="mt-5" />
        <div className="space-y-3 pt-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <ShieldAlert className="size-3.5 text-destructive" strokeWidth={1.75} /> {t('dangerZoneTitle')}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 rounded-md border bg-background p-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{t('resetPasswordLabel')}</div>
                <div className="text-xs text-muted-foreground">{t('resetPasswordHint')}</div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
                disabled={resetting}
              >
                <KeyRound className="size-3.5" strokeWidth={1.75} />
                {resetting ? tCommon('loading') : t('resetPassword')}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/[0.03] p-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{t('archiveMemberLabel')}</div>
                <div className="text-xs text-muted-foreground">{t('archiveMemberHint')}</div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmArchiveOpen(true)}
                disabled={archiving}
              >
                <UserMinus className="size-3.5" strokeWidth={1.75} />
                {archiving ? tCommon('archiving') : tCommon('archive')}
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(false)}>{tCommon('close')}</Button>
          <Button onClick={save} disabled={!dirty || saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : tCommon('save')}
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmArchiveOpen}
          onOpenChange={setConfirmArchiveOpen}
          title={t('archiveMemberTitle')}
          description={t('archiveMemberBody', { name: target.name })}
          confirmLabel={tCommon('archive')}
          cancelLabel={tCommon('cancel')}
          destructive
          onConfirm={archive}
        />

        <ConfirmDialog
          open={confirmResetOpen}
          onOpenChange={setConfirmResetOpen}
          title={t('resetPasswordConfirmTitle')}
          description={t('resetPasswordConfirmBody', { name: target.name })}
          confirmLabel={t('resetPassword')}
          cancelLabel={tCommon('cancel')}
          onConfirm={resetPassword}
        />

        <ResetPasswordResultDialog
          result={resetResult}
          onClose={() => setResetResult(null)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordResultDialog({
  result,
  onClose,
}: {
  result: { password: string; email: string } | null;
  onClose: () => void;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <Dialog open={!!result} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('resetPasswordResultTitle')}</DialogTitle>
          <DialogDescription>{t('resetPasswordResultBody')}</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-2 rounded-md border bg-background p-3">
            <div className="text-xs text-muted-foreground">{t('email')}</div>
            <div className="font-mono text-sm">{result.email}</div>
            <div className="pt-2 text-xs text-muted-foreground">{t('newPassword')}</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 select-all rounded bg-muted px-2 py-1 font-mono text-sm">{result.password}</code>
              <Button variant="outline" size="sm" onClick={copy}>
                {copied ? <Check className="size-3.5" strokeWidth={1.75} /> : <Copy className="size-3.5" strokeWidth={1.75} />}
                {copied ? t('copied') : t('copy')}
              </Button>
            </div>
          </div>
        ) : null}
        <DialogFooter>
          <Button onClick={onClose}>{tCommon('close')}</Button>
        </DialogFooter>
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
