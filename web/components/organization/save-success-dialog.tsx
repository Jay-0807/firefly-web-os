'use client';

import { useState, useMemo } from 'react';
import { Download, Copy, Check, KeyRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export type CreatedCredential = {
  employeeName: string;
  email: string;
  password: string;
};

export type SaveSuccessDialogProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  credentials: CreatedCredential[];
};

/**
 * Jobs critique §3.6 + §5.3 (P1 #8): save success was previously a toast plus
 * some badge recoloring, which gave the 50-employee bulk-save moment no
 * ceremony. This dialog is the ceremony:
 *
 * - Opens automatically after a successful save that actually *created*
 *   accounts (not every save — only when there are fresh credentials).
 * - Shows each new employee's initial password inline (plaintext, one time).
 * - Offers CSV download and "copy all" so users can persist credentials to
 *   their password manager before the tab closes.
 * - Requires the user to tick "I have recorded these credentials" before the
 *   Close button enables. No sneaking past — if they dismiss via Escape or
 *   the corner X (Radix default), the passwords are gone anyway, so the
 *   acknowledgement checkbox is an honest prompt, not a hard gate.
 */
export function SaveSuccessDialog({ open, onOpenChange, credentials }: SaveSuccessDialogProps) {
  const t = useTranslations('organization');
  const [acknowledged, setAcknowledged] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const csv = useMemo(() => {
    const header = 'name,email,password\n';
    const lines = credentials
      .map((c) => `"${c.employeeName.replace(/"/g, '""')}","${c.email}","${c.password}"`)
      .join('\n');
    return header + lines;
  }, [credentials]);

  function handleDownload() {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `org-credentials-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyAll() {
    try {
      await navigator.clipboard.writeText(csv);
      setCopiedAll(true);
      toast.success(t('copied'));
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // noop — clipboard can fail in insecure contexts
    }
  }

  async function handleCopyOne(password: string) {
    try {
      await navigator.clipboard.writeText(password);
      toast.success(t('copied'));
    } catch {
      // noop
    }
  }

  // Reset ack when dialog closes so reopening requires re-confirming.
  function handleOpenChange(v: boolean) {
    if (!v) setAcknowledged(false);
    onOpenChange(v);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-full bg-[color:var(--color-accent-green)]/15 text-[color:var(--color-accent-green)]">
              <KeyRound className="size-4" strokeWidth={1.75} />
            </span>
            <DialogTitle className="font-serif">{t('saveSuccessDialogTitle')}</DialogTitle>
          </div>
          <DialogDescription>{t('saveSuccessDialogSubtitle')}</DialogDescription>
        </DialogHeader>

        {credentials.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('saveSuccessEmpty')}</p>
        ) : (
          <>
            <div className="text-xs text-muted-foreground">
              {t('saveSuccessCountLine', { count: credentials.length })}
            </div>
            <div className="max-h-72 overflow-y-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t('credentialEmail')}</th>
                    <th className="px-3 py-2 font-medium">{t('credentialPassword')}</th>
                    <th className="w-10 px-3 py-2" aria-label="copy" />
                  </tr>
                </thead>
                <tbody>
                  {credentials.map((c, i) => (
                    <tr key={c.email + i} className="border-t">
                      <td className="px-3 py-2 align-top">
                        <div className="font-medium text-foreground">{c.employeeName}</div>
                        <div className="text-muted-foreground">{c.email}</div>
                      </td>
                      <td className="px-3 py-2 align-top">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                          {c.password}
                        </code>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={t('copyPassword')}
                          onClick={() => handleCopyOne(c.password)}
                        >
                          <Copy className="size-3.5" strokeWidth={1.75} />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={handleDownload} className="gap-1.5">
                <Download className="size-3.5" strokeWidth={1.75} /> {t('downloadCsv')}
              </Button>
              <Button size="sm" variant="outline" onClick={handleCopyAll} className="gap-1.5">
                {copiedAll ? (
                  <Check className="size-3.5" strokeWidth={1.75} />
                ) : (
                  <Copy className="size-3.5" strokeWidth={1.75} />
                )}
                {copiedAll ? t('copied') : t('copyAll')}
              </Button>
            </div>
          </>
        )}

        <label className="mt-2 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 size-4 rounded border-input text-primary focus:ring-ring"
          />
          <span className="text-muted-foreground">{t('saveSuccessAcknowledge')}</span>
        </label>

        <DialogFooter>
          <Button
            onClick={() => handleOpenChange(false)}
            disabled={credentials.length > 0 && !acknowledged}
          >
            {t('saveSuccessClose')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
