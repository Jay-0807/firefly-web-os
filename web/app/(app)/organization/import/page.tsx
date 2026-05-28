'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Upload, MessageSquareText, Loader2, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ImportPreview, type EditableDept, type EditableEmp } from '@/components/organization/import-preview';
import { ImportDone } from '@/components/organization/import-done';
import { MultiStageProgress } from '@/components/shared/multi-stage-progress';
import { ImageDropzone, type CompressedImage } from '@/components/organization/image-dropzone';
import { useOrgDraftStore, type DraftDept, type DraftEmp } from '@/lib/store-org-draft';
import { generateDraftPassword } from '@/lib/utils/draft-password';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type Tab = 'describe' | 'document' | 'image';
type Step = 'input' | 'preview' | 'done';

type ParseResult = {
  departments: Array<{ name: string; parent?: string | null; description?: string | null }>;
  employees: Array<{
    name: string;
    email: string;
    title: string;
    department: string;
    role: 'owner' | 'admin' | 'manager' | 'employee';
  }>;
};

export default function OrgImportPage() {
  const router = useRouter();
  const t = useTranslations('organization');
  const tErr = useTranslations('errors');

  const [step, setStep] = useState<Step>('input');
  const [tab, setTab] = useState<Tab>('describe');
  const [description, setDescription] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<CompressedImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<{ departments: EditableDept[]; employees: EditableEmp[] }>({
    departments: [],
    employees: [],
  });
  const [committing, setCommitting] = useState(false);
  const setDraftStore = useOrgDraftStore((s) => s.setDraft);

  async function parse() {
    setLoading(true);
    setError(null);
    const source = tab === 'describe' ? 'natural_language' : tab === 'document' ? 'document' : 'image';
    const payload =
      source === 'natural_language'
        ? { description }
        : source === 'document'
        ? { documentText }
        : imageFile
        ? { imageDataUrl: imageFile.dataUrl }
        : { imageUrl };
    try {
      const data = await api.post<{ parseResult: ParseResult }>('/api/org/import/parse', {
        source,
        payload,
      });
      const pr = data.parseResult;
      setDrafts({
        departments: pr.departments.map((d, i) => ({
          clientId: `d-${i}-${d.name}`,
          name: d.name,
          parent: d.parent ?? null,
          description: d.description ?? '',
        })),
        employees: pr.employees.map((e, i) => ({
          clientId: `e-${i}-${e.email}`,
          name: e.name,
          email: e.email,
          title: e.title,
          department: e.department,
          role: e.role,
          accountMode: 'create',
        })),
      });
      setStep('preview');
    } catch (e) {
      setError(tErr(humanizeError(e)));
    } finally {
      setLoading(false);
    }
  }

  async function commit() {
    setCommitting(true);
    setError(null);

    // Step 1: server-side validation only — no DB writes, no auth provisioning.
    // (Per 2026-04-24 design drift, those happen at /organization save time.)
    const body = {
      departments: drafts.departments.map((d) => ({
        name: d.name,
        parent: d.parent,
        description: d.description || null,
      })),
      employees: drafts.employees.map((e) => ({
        name: e.name,
        email: e.email,
        title: e.title,
        department: e.department,
        role: e.role,
        accountMode: e.accountMode,
      })),
    };
    try {
      await api.post('/api/org/import/commit', body);
    } catch (e) {
      setCommitting(false);
      setError(tErr(humanizeError(e)));
      return;
    }
    setCommitting(false);

    // Step 2: convert validated draft → draft-store shape (with stable client ids
    // for departments and a generated preview password per 'create' employee).
    const deptIdByName = new Map<string, string>();
    const draftDepts: DraftDept[] = drafts.departments.map((d, i) => {
      const id = `d-${i}-${d.clientId}`;
      deptIdByName.set(d.name, id);
      return {
        id,
        name: d.name,
        parentId: null, // wired up in next pass
        description: d.description || null,
      };
    });
    for (let i = 0; i < drafts.departments.length; i++) {
      const src = drafts.departments[i];
      if (src.parent) {
        draftDepts[i].parentId = deptIdByName.get(src.parent) ?? null;
      }
    }

    const passwords: Record<string, string> = {};
    const draftEmps: DraftEmp[] = drafts.employees.map((e) => {
      const id = e.clientId;
      if (e.accountMode === 'create') passwords[id] = generateDraftPassword();
      return {
        id,
        name: e.name,
        email: e.email.trim().toLowerCase(),
        title: e.title || null,
        role: e.role === 'employee' ? 'employee' : (e.role as DraftEmp['role']),
        accountMode: e.accountMode,
        departmentId: deptIdByName.get(e.department) ?? null,
        projectRole: null,
        serverEmployeeId: null,
      };
    });

    setDraftStore({ departments: draftDepts, employees: draftEmps, passwords });
    setStep('done');
  }

  return (
    <div className="mx-auto max-w-5xl p-8">
      <StepBadges current={step} />

      {step === 'input' ? (
        <>
          <h1 className="mt-6 font-serif text-2xl tracking-tight">{t('importTitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('importSubtitle')}</p>

          <div className="mt-6 flex gap-2 border-b">
            <TabButton active={tab === 'describe'} onClick={() => setTab('describe')} icon={MessageSquareText} label={t('importTabDescribe')} />
            <TabButton active={tab === 'document'} onClick={() => setTab('document')} icon={FileText} label={t('importTabDocument')} />
            <TabButton active={tab === 'image'} onClick={() => setTab('image')} icon={Upload} label={t('importTabImage')} />
          </div>

          <Card className="mt-4">
            <CardContent className="p-4">
              {tab === 'describe' ? (
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={10}
                  placeholder={t('importDescribePlaceholder')}
                  className="w-full resize-none rounded-md border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              ) : null}
              {tab === 'document' ? (
                <textarea
                  value={documentText}
                  onChange={(e) => setDocumentText(e.target.value)}
                  rows={12}
                  placeholder={t('importDocumentPlaceholder')}
                  className="w-full resize-none rounded-md border bg-background p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              ) : null}
              {tab === 'image' ? (
                <div className="space-y-3">
                  <ImageDropzone value={imageFile} onChange={setImageFile} onError={setError} />
                  <div className="flex items-center gap-2 py-1">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs text-muted-foreground">{t('orUseUrl')}</span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                  <Input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    disabled={!!imageFile}
                  />
                  <p className="text-xs text-muted-foreground">{t('importImageNote')}</p>
                </div>
              ) : null}

              {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
              <div className="mt-4 flex justify-end">
                <Button onClick={parse} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> {t('importExtracting')}
                    </>
                  ) : (
                    t('importExtract')
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <Card className="mt-4">
              <CardContent className="py-6">
                <MultiStageProgress
                  title={t('importStageTitle')}
                  stages={[
                    { key: 's1', label: t('importStage1'), estMs: 2500 },
                    { key: 's2', label: t('importStage2'), estMs: 4500 },
                    { key: 's3', label: t('importStage3'), estMs: 4000 },
                    { key: 's4', label: t('importStage4'), estMs: 4000 },
                    { key: 's5', label: t('importStage5'), estMs: 2500 },
                    { key: 's6', label: t('importStage6'), estMs: 2000 },
                  ]}
                />
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      {step === 'preview' ? (
        <ImportPreview
          drafts={drafts}
          onChange={setDrafts}
          onBack={() => setStep('input')}
          onCommit={commit}
          error={error}
          committing={committing}
        />
      ) : null}

      {step === 'done' ? (
        <ImportDone
          stashedCounts={{
            departments: drafts.departments.length,
            employees: drafts.employees.length,
          }}
          onGoOrganization={() => router.push('/organization')}
          onImportMore={() => {
            setDrafts({ departments: [], employees: [] });
            setDescription('');
            setDocumentText('');
            setImageUrl('');
            setImageFile(null);
            setStep('input');
          }}
        />
      ) : null}
    </div>
  );
}

function StepBadges({ current }: { current: Step }) {
  const t = useTranslations('organization');
  const items: Array<{ key: Step; label: string }> = [
    { key: 'input', label: t('stepInput') },
    { key: 'preview', label: t('stepPreview') },
    { key: 'done', label: t('stepDone') },
  ];
  const currentIdx = items.findIndex((i) => i.key === current);

  return (
    <ol className="flex items-center gap-2 text-xs">
      {items.map((it, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        return (
          <li key={it.key} className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex size-5 items-center justify-center rounded-full border text-[10px]',
                done ? 'border-primary bg-primary text-primary-foreground' : '',
                active ? 'border-primary text-primary' : 'text-muted-foreground'
              )}
            >
              {done ? <Check className="size-3" strokeWidth={2} /> : idx + 1}
            </span>
            <span className={cn(active ? 'font-medium text-foreground' : 'text-muted-foreground')}>{it.label}</span>
            {idx < items.length - 1 ? <span className="mx-1 h-px w-8 bg-border" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors',
        active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
      )}
    >
      <Icon className="size-3.5" strokeWidth={1.75} />
      {label}
    </button>
  );
}
