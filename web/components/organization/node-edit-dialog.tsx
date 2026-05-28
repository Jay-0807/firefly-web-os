'use client';

import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import type { DraftDept, DraftEmp } from '@/lib/store-org-draft';

type Mode = 'add' | 'edit';

const ROLES: Array<DraftEmp['role']> = ['owner', 'admin', 'manager', 'employee'];
const ACCOUNT_MODES: Array<DraftEmp['accountMode']> = ['create', 'bind', 'none'];

export type NodeEditDialogProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
  initial?: DraftEmp | null;
  /** When mode='add' as a child of an existing node, prefill the parent dept. */
  parentDeptId?: string | null;
  departments: DraftDept[];
  /** Default email domain for auto-suggest (`{slug}@{org}.local`). */
  emailDomain: string;
  onSubmit: (emp: DraftEmp) => void;
};

/** Best-effort ASCII slug used for the email auto-suggest. */
function slugifyName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
}

export function NodeEditDialog({
  open,
  onOpenChange,
  mode,
  initial,
  parentDeptId,
  departments,
  emailDomain,
  onSubmit,
}: NodeEditDialogProps) {
  const t = useTranslations('organization');

  const [name, setName] = useState(initial?.name ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [role, setRole] = useState<DraftEmp['role']>(initial?.role ?? 'employee');
  const [accountMode, setAccountMode] = useState<DraftEmp['accountMode']>(initial?.accountMode ?? 'create');
  const [departmentId, setDepartmentId] = useState<string | null>(
    initial?.departmentId ?? parentDeptId ?? departments[0]?.id ?? null
  );

  // Reset form whenever the dialog re-opens for a different node.
  useEffect(() => {
    if (open) {
      setName(initial?.name ?? '');
      setTitle(initial?.title ?? '');
      setEmail(initial?.email ?? '');
      setEmailTouched(Boolean(initial?.email));
      setRole(initial?.role ?? 'employee');
      setAccountMode(initial?.accountMode ?? 'create');
      setDepartmentId(initial?.departmentId ?? parentDeptId ?? departments[0]?.id ?? null);
    }
  }, [open, initial, parentDeptId, departments]);

  // Auto-suggest the email until the admin types something.
  useEffect(() => {
    if (!emailTouched && name) {
      const slug = slugifyName(name);
      if (slug) setEmail(`${slug}@${emailDomain}`);
    }
  }, [name, emailDomain, emailTouched]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const canSubmit = name.trim().length > 0 && emailValid;

  function handleSubmit() {
    if (!canSubmit) return;
    const id = initial?.id ?? `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    onSubmit({
      id,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      title: title.trim() || null,
      role,
      accountMode,
      departmentId,
      projectRole: initial?.projectRole ?? null,
      serverEmployeeId: initial?.serverEmployeeId ?? null,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? t('nodeAdd') : t('nodeEdit')}</DialogTitle>
          <DialogDescription>{t('nodeFormHint')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label={t('nodeFormName')} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label={t('nodeFormTitle')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field
            label={t('nodeFormEmail')}
            required
            error={email.length > 0 && !emailValid ? t('nodeFormEmailInvalid') : undefined}
          >
            <Input
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailTouched(true);
              }}
              type="email"
            />
          </Field>
          <Field label={t('nodeFormParent')}>
            <select
              value={departmentId ?? ''}
              onChange={(e) => setDepartmentId(e.target.value || null)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="">{t('parentNone')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('nodeFormRole')}>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as DraftEmp['role'])}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm capitalize"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('nodeFormAccount')}>
            <div className="flex gap-1.5">
              {ACCOUNT_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAccountMode(m)}
                  className={cn(
                    'flex-1 rounded-md border px-2 py-1.5 text-xs transition-colors',
                    accountMode === m
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-input text-muted-foreground hover:border-border hover:text-foreground'
                  )}
                >
                  {m === 'create' ? t('accountCreate') : m === 'bind' ? t('accountBind') : t('accountNone')}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {accountMode === 'create'
                ? t('accountCreateHint')
                : accountMode === 'bind'
                ? t('accountBindHint')
                : t('accountNoneHint')}
            </p>
          </Field>

          {mode === 'add' ? (
            <Badge variant="outline" className="text-[10px]">
              {t('nodeFormDraftHint')}
            </Badge>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {mode === 'add' ? t('nodeAddConfirm') : t('nodeEditConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
