import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { ArrowRight, Network, Users, Workflow } from 'lucide-react';
import { LanguageSwitcher } from '@/components/shared/language-switcher';

export default async function LandingPage() {
  const t = await getTranslations('landing');
  const tCommon = await getTranslations('common');

  return (
    <main className="flex min-h-screen flex-col">
      <nav className="flex items-center justify-between px-8 py-5 border-b">
        <div className="flex items-center gap-2">
          <Network className="size-5 text-primary" strokeWidth={1.75} />
          <span className="font-serif text-lg tracking-tight">{tCommon('appName')}</span>
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Button variant="ghost" asChild size="sm">
            <Link href="/login">{tCommon('signIn')}</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/signup">{tCommon('getStarted')}</Link>
          </Button>
        </div>
      </nav>

      <section className="flex flex-1 flex-col items-center justify-center px-8 py-20 text-center">
        <h1 className="font-serif text-5xl leading-[1.05] tracking-tight md:text-6xl max-w-4xl">
          {t('heroLineA')} <span className="text-primary">{t('heroLineAHighlight')}</span>
          {t('heroLineADot')}
          <br />
          {t('heroLineB')} <em className="not-italic text-primary">{t('heroLineBHighlight')}</em>
          {t('heroLineBDot')}
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted-foreground">{t('subtitle')}</p>
        <div className="mt-10 flex items-center gap-3">
          <Button size="lg" asChild>
            <Link href="/signup">
              {t('startFree')} <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/login">{tCommon('signIn')}</Link>
          </Button>
        </div>
      </section>

      <section className="px-8 py-16 bg-secondary/50 border-t">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 md:grid-cols-3">
          <Pillar Icon={Users} title={t('pillar1Title')} body={t('pillar1Body')} />
          <Pillar Icon={Network} title={t('pillar2Title')} body={t('pillar2Body')} />
          <Pillar Icon={Workflow} title={t('pillar3Title')} body={t('pillar3Body')} />
        </div>
      </section>

      <footer className="border-t px-8 py-6 text-sm text-muted-foreground text-center">
        {t('footer')}
      </footer>
    </main>
  );
}

function Pillar({ Icon, title, body }: { Icon: React.ElementType; title: string; body: string }) {
  return (
    <div className="space-y-3">
      <Icon className="size-6 text-primary" strokeWidth={1.75} />
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
