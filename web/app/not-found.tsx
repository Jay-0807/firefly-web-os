import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/**
 * Step D batch-2 U10: branded 404 page replacing Next.js's default. Server
 * component — useTranslations works in async-rendered server components.
 */
export default function NotFound() {
  const t = useTranslations('errors');

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <Compass className="size-10 text-muted-foreground" strokeWidth={1.5} />
        <div className="space-y-1">
          <h1 className="font-serif text-xl tracking-tight">{t('notFoundTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('notFoundBody')}</p>
        </div>
        <Button asChild>
          <Link href="/">{t('backHome')}</Link>
        </Button>
      </Card>
    </div>
  );
}
