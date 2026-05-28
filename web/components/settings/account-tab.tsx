'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Loader2, Save, ShieldAlert, Trash2, UserCircle, Pencil, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

/**
 * "My account" tab — the personal half of the settings page. Covers:
 * - read-only identity snapshot (name/email/role — editable in /members by admins)
 * - change password (Better Auth validates the *current* password server-side,
 *   which is the P0 contract from polish-plan §8)
 * - delete account, with "type your account name" confirmation (stronger than
 *   yes/no, survives muscle-memory clicks). Owners are blocked server-side
 *   in auth.ts#beforeDelete.
 *
 * Everything here is self-service — an admin managing *other* members uses
 * the Members tab. The split matters: the Members tab never lets an admin
 * "change X's password" because Better Auth's change-password requires the
 * current password by design. Admin-triggered password *reset* (generates
 * a new one) lives under Members → Edit → "Reset password".
 */
export function AccountTab({
  userName,
  userEmail,
  role,
}: {
  userName: string;
  userEmail: string;
  role: string;
}) {
  const t = useTranslations('settings');
  return (
    <div className="max-w-2xl space-y-6">
      <ProfileCard userName={userName} userEmail={userEmail} role={role} />

      <PasswordCard />

      <DangerZoneCard userName={userName} />
    </div>
  );
}

function ProfileCard({ userName, userEmail, role }: { userName: string; userEmail: string; role: string }) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(userName);
  const [saving, setSaving] = useState(false);

  const dirty = draftName.trim() !== userName.trim() && draftName.trim().length > 0;

  async function save() {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await api.post('/api/users/me/rename', { name: draftName.trim() });
      toast.success(t('renameSuccess'));
      setEditing(false);
      // Refresh server components (sidebar, my-agent header, etc) so the
      // new name shows up everywhere without a full reload.
      router.refresh();
    } catch (e) {
      toast.error(t('renameError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setDraftName(userName);
    setEditing(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserCircle className="size-4 text-primary" strokeWidth={1.75} /> {t('accountProfileTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {/* Name row — editable */}
        <div className="flex items-center justify-between gap-3 border-b py-2">
          <span className="text-muted-foreground">{t('name')}</span>
          {editing ? (
            <div className="flex flex-1 items-center justify-end gap-2">
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="h-8 max-w-[240px] text-sm"
                autoFocus
                disabled={saving}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void save();
                  if (e.key === 'Escape') cancel();
                }}
              />
              <Button
                size="sm"
                onClick={save}
                disabled={!dirty || saving}
                className="h-8 gap-1 text-xs"
              >
                {saving ? <Loader2 className="size-3 animate-spin" strokeWidth={1.75} /> : <Save className="size-3" strokeWidth={1.75} />}
                {saving ? tCommon('saving') : tCommon('save')}
              </Button>
              <Button size="sm" variant="ghost" onClick={cancel} disabled={saving} className="h-8 px-2">
                <X className="size-3.5" strokeWidth={1.75} />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs">{userName}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing(true)}
                className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Pencil className="size-3" strokeWidth={1.75} />
              </Button>
            </div>
          )}
        </div>
        <KV k={t('email')} v={userEmail} />
        <KV k={t('role')} v={role} />
        <p className="pt-2 text-xs text-muted-foreground">{t('accountProfileHint')}</p>
      </CardContent>
    </Card>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b py-2 last:border-b-0">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-mono text-xs capitalize">{v}</span>
    </div>
  );
}

function PasswordCard() {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [saving, setSaving] = useState(false);

  const minLen = 8;
  const mismatch = next.length > 0 && confirm.length > 0 && next !== confirm;
  const tooShort = next.length > 0 && next.length < minLen;
  const disabled = !current || !next || !confirm || mismatch || tooShort || saving;

  async function submit() {
    if (disabled) return;
    setSaving(true);
    try {
      // Better Auth validates `currentPassword` server-side — a wrong value
      // returns BAD_REQUEST with INVALID_PASSWORD. Don't try to verify it
      // client-side; the server is the contract point.
      const res = await authClient.changePassword({
        newPassword: next,
        currentPassword: current,
        revokeOtherSessions: true,
      });
      if ('error' in res && res.error) {
        throw new Error(res.error.message ?? 'change failed');
      }
      toast.success(t('passwordChangeSuccess'));
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (e) {
      toast.error(t('passwordChangeError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4 text-primary" strokeWidth={1.75} /> {t('passwordTitle')}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t('passwordSubtitle')}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Field label={t('currentPassword')}>
          <div className="relative">
            <Input
              type={showCurrent ? 'text' : 'password'}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              className="pr-9"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showCurrent ? t('hidePassword') : t('showPassword')}
            >
              {showCurrent ? <EyeOff className="size-3.5" strokeWidth={1.75} /> : <Eye className="size-3.5" strokeWidth={1.75} />}
            </button>
          </div>
        </Field>
        <Field label={t('newPassword')}>
          <div className="relative">
            <Input
              type={showNext ? 'text' : 'password'}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              className="pr-9"
            />
            <button
              type="button"
              onClick={() => setShowNext((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showNext ? t('hidePassword') : t('showPassword')}
            >
              {showNext ? <EyeOff className="size-3.5" strokeWidth={1.75} /> : <Eye className="size-3.5" strokeWidth={1.75} />}
            </button>
          </div>
          {tooShort ? (
            <p className="text-xs text-destructive">{t('passwordTooShort', { min: minLen })}</p>
          ) : (
            <p className="text-xs text-muted-foreground">{t('passwordHint', { min: minLen })}</p>
          )}
        </Field>
        <Field label={t('confirmPassword')}>
          <Input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
          {mismatch ? <p className="text-xs text-destructive">{t('passwordMismatch')}</p> : null}
        </Field>
        <div className="flex justify-end pt-2">
          <Button onClick={submit} disabled={disabled}>
            {saving ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} /> : <Save className="size-3.5" strokeWidth={1.75} />}
            {saving ? tCommon('saving') : t('changePassword')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DangerZoneCard({ userName }: { userName: string }) {
  const t = useTranslations('settings');
  const [open, setOpen] = useState(false);
  return (
    <Card className="border-destructive/40">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-destructive">
          <ShieldAlert className="size-4" strokeWidth={1.75} /> {t('dangerZoneTitle')}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t('dangerZoneSubtitle')}</p>
      </CardHeader>
      <Separator />
      <CardContent className="flex flex-col items-start gap-2 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <div className="text-sm font-medium">{t('deleteAccountLabel')}</div>
          <p className="text-xs text-muted-foreground">{t('deleteAccountHint')}</p>
        </div>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          <Trash2 className="size-3.5" strokeWidth={1.75} /> {t('deleteAccount')}
        </Button>
      </CardContent>
      <DeleteAccountDialog open={open} onOpenChange={setOpen} accountName={userName} />
    </Card>
  );
}

function DeleteAccountDialog({
  open,
  onOpenChange,
  accountName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accountName: string;
}) {
  const t = useTranslations('settings');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);

  const matches = typed.trim() === accountName.trim() && accountName.length > 0;

  async function submit() {
    if (!matches || deleting) return;
    setDeleting(true);
    try {
      const res = await authClient.deleteUser();
      if ('error' in res && res.error) {
        throw new Error(res.error.message ?? 'delete failed');
      }
      toast.success(t('deleteAccountSuccess'));
      // Whether BA revoked the session or not, send them back to the
      // marketing page — the app shell will redirect anonymous visits to
      // /login automatically on the next server round-trip.
      router.replace('/');
    } catch (e) {
      toast.error(t('deleteAccountError'), { description: tErr(humanizeError(e)) });
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (!deleting ? onOpenChange(v) : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-destructive">{t('deleteAccountDialogTitle')}</DialogTitle>
          <DialogDescription>{t('deleteAccountDialogBody')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {t('deleteAccountConfirmInstruction', { name: accountName })}
          </div>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={accountName}
            autoFocus
            autoComplete="off"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={deleting}>
            {tCommon('cancel')}
          </Button>
          <Button variant="destructive" onClick={submit} disabled={!matches || deleting}>
            {deleting ? <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} /> : <Trash2 className="size-3.5" strokeWidth={1.75} />}
            {deleting ? t('deletingAccount') : t('deleteAccount')}
          </Button>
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
