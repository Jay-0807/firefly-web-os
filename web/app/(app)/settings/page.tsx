import { Settings as SettingsIcon } from 'lucide-react';
import { eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountTab } from '@/components/settings/account-tab';
import { MembersTab } from '@/components/settings/members-tab';
import { DepartmentsTab } from '@/components/settings/departments-tab';
import { ProjectsTab } from '@/components/settings/projects-tab';
import { OrganizationTab } from '@/components/settings/organization-tab';

export default async function SettingsPage() {
  const session = await requireSession();
  const t = await getTranslations('settings');
  const [org] = await db.select().from(organizations).where(eq(organizations.id, session.orgId)).limit(1);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <SettingsIcon className="size-3.5" strokeWidth={1.75} />
          {session.role}
        </div>
      </header>
      <div className="flex-1 overflow-auto p-6">
        {/*
          Tab order reflects identity-first product positioning (Jobs §1 P0):
          1. Account  — "who am I here"  (default — personal data is the
             first thing the user came in to manage)
          2. Organization — "what workspace is this" (identity + IA anchor)
          3. Members/Departments/Projects — the CRUD back-office
          Before: members was default and Organization was the last, hollowest
          tab. After: the identity tabs come first and default to Account.
        */}
        <Tabs defaultValue="account" className="w-full">
          <TabsList>
            <TabsTrigger value="account">{t('tabAccount')}</TabsTrigger>
            <TabsTrigger value="organization">{t('tabOrganization')}</TabsTrigger>
            <TabsTrigger value="members">{t('tabMembers')}</TabsTrigger>
            <TabsTrigger value="departments">{t('tabDepartments')}</TabsTrigger>
            <TabsTrigger value="projects">{t('tabProjects')}</TabsTrigger>
          </TabsList>
          <TabsContent value="account">
            <AccountTab userName={session.userName} userEmail={session.userEmail} role={session.role} />
          </TabsContent>
          <TabsContent value="organization">
            <OrganizationTab orgName={org?.name ?? '—'} orgSlug={org?.slug ?? '—'} />
          </TabsContent>
          <TabsContent value="members">
            <MembersTab />
          </TabsContent>
          <TabsContent value="departments">
            <DepartmentsTab />
          </TabsContent>
          <TabsContent value="projects">
            <ProjectsTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
