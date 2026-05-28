'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Network } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/client';
import { Separator } from '@/components/ui/separator';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

export default function LoginPage() {
  const router = useRouter();
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<{ github: boolean; google: boolean }>({ github: false, google: false });

  useEffect(() => {
    api
      .get<{ github: boolean; google: boolean }>('/api/auth/providers')
      .then((data) => setProviders(data))
      .catch(() => {});
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: err } = await authClient.signIn.email({ email, password });
    setLoading(false);
    if (err) {
      setError(tErr(humanizeError(err)));
      return;
    }
    router.push('/my-agent');
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Network className="size-5 text-primary" strokeWidth={1.75} />
          <span className="font-serif text-lg tracking-tight">{tCommon('appName')}</span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('welcomeBack')}</CardTitle>
            <CardDescription>{t('welcomeBackDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            {(providers.github || providers.google) ? (
              <div className="mb-4 space-y-2">
                {providers.github ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => authClient.signIn.social({ provider: 'github', callbackURL: '/my-agent' })}
                  >
                    {t('continueWithGitHub')}
                  </Button>
                ) : null}
                {providers.google ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => authClient.signIn.social({ provider: 'google', callbackURL: '/my-agent' })}
                  >
                    {t('continueWithGoogle')}
                  </Button>
                ) : null}
                <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
                  <Separator className="flex-1" />
                  {t('orEmail')}
                  <Separator className="flex-1" />
                </div>
              </div>
            ) : null}
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-sm font-medium">{t('email')}</label>
                <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="password" className="text-sm font-medium">{t('password')}</label>
                <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? t('signingIn') : tCommon('signIn')}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {t('noAccount')}{' '}
              <Link href="/signup" className="text-primary underline-offset-4 hover:underline">
                {tCommon('signUp')}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
