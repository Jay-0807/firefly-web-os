'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Network } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/client';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

export default function SignupPage() {
  const router = useRouter();
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: authErr } = await authClient.signUp.email({ email, password, name });
    if (authErr) {
      setLoading(false);
      setError(tErr(humanizeError(authErr)));
      return;
    }
    try {
      await api.post('/api/org/provision', { orgName, userName: name });
    } catch (err) {
      setLoading(false);
      setError(tErr(humanizeError(err)));
      return;
    }
    setLoading(false);
    router.push('/organization/import');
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
            <CardTitle>{t('createWorkspace')}</CardTitle>
            <CardDescription>{t('createWorkspaceDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <Field label={t('yourName')} value={name} onChange={setName} autoComplete="name" required />
              <Field label={t('workEmail')} value={email} onChange={setEmail} type="email" autoComplete="email" required />
              <Field label={t('password')} value={password} onChange={setPassword} type="password" autoComplete="new-password" required />
              <Field label={t('orgName')} value={orgName} onChange={setOrgName} required />
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? t('settingUp') : t('createWorkspace')}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {t('alreadyHave')}{' '}
              <Link href="/login" className="text-primary underline-offset-4 hover:underline">
                {tCommon('signIn')}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <Input
        type={type}
        value={value}
        autoComplete={autoComplete}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
