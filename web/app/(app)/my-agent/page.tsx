import Link from 'next/link';
import type { Route } from 'next';
import { eq } from 'drizzle-orm';
import { Bot, Network, AlertTriangle } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getAppSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, employees } from '@/lib/db/schema';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MyAgentWorkbench } from '@/components/my-agent/workbench';

// `/my-agent` is the user's home — clicking it from the sidebar must always
// land here, never redirect away. Even if the user has no employee record
// (not yet added to any org) or no agent (org imported but they aren't in it),
// we render an inline empty state explaining the situation, with a single
// CTA back to /organization where the issue can actually be fixed.
export default async function MyAgentPage() {
  const t = await getTranslations('myAgent');
  const session = await getAppSession();

  // Case A — Better Auth says we're signed in but the user isn't an employee
  // of any org. The org/save flow likely overwrote the org tree without
  // including this user.
  if (!session) {
    return (
      <EmptyShell
        Icon={AlertTriangle}
        tone="warning"
        title={t('noEmployeeTitle')}
        body={t('noEmployeeBody')}
        cta={{ href: '/organization', label: t('noEmployeeCta') }}
      />
    );
  }

  const [owner] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, session.employeeId))
    .limit(1);

  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.ownerEmployeeId, session.employeeId))
    .limit(1);

  // Case B — employee exists but has no agent yet. Send them to /organization
  // (the chart) where they can activate their own node, not back to /import.
  if (!agent) {
    return (
      <EmptyShell
        Icon={Bot}
        tone="primary"
        title={t('noAgentTitle')}
        body={t('noAgentBody', { name: owner?.name ?? '' })}
        cta={{ href: '/organization', label: t('noAgentCta') }}
      />
    );
  }

  return (
    <MyAgentWorkbench
      agent={{
        id: agent.id,
        name: agent.name,
        model: agent.model,
        status: agent.status,
      }}
      owner={{
        id: owner.id,
        name: owner.name,
        title: owner.title ?? 'Employee',
      }}
    />
  );
}

function EmptyShell({
  Icon,
  tone,
  title,
  body,
  cta,
}: {
  Icon: React.ElementType;
  tone: 'primary' | 'warning';
  title: string;
  body: string;
  cta: { href: Route; label: string };
}) {
  const ringClass = tone === 'warning' ? 'border-[color:var(--color-accent-amber)]/40 bg-[color:var(--color-accent-amber)]/5' : 'border-primary/30 bg-primary/5';
  const iconColor = tone === 'warning' ? 'text-[color:var(--color-accent-amber)]' : 'text-primary';
  return (
    <div className="flex h-full items-center justify-center p-10">
      <Card className={`max-w-md ${ringClass}`}>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <Icon className={`size-8 ${iconColor}`} strokeWidth={1.5} />
          <div className="space-y-2">
            <p className="text-base font-medium">{title}</p>
            <p className="text-sm text-muted-foreground">{body}</p>
          </div>
          <Button asChild>
            <Link href={cta.href}>
              <Network className="size-4" strokeWidth={1.75} /> {cta.label}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
