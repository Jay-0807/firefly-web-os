'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/**
 * Step D batch-2 U10: route-level error boundary. Catches errors thrown by
 * any descendant page or layout. Logs the digest server-side via Next.js;
 * here we just show a branded fallback with a Reset button.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errors');

  useEffect(() => {
    console.error('[app/error]', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <AlertTriangle className="size-10 text-destructive" strokeWidth={1.5} />
        <div className="space-y-1">
          <h1 className="font-serif text-xl tracking-tight">{t('pageErrorTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('pageErrorBody')}</p>
        </div>
        {error.digest ? (
          <p className="font-mono text-xs text-muted-foreground/70">
            {t('errorRef')}: {error.digest}
          </p>
        ) : null}
        <Button onClick={reset}>{t('retryAction')}</Button>
      </Card>
    </div>
  );
}
