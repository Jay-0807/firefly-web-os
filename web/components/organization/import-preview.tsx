'use client';

import { useMemo } from 'react';
import { Plus, Trash2, Building2, User, KeyRound, Link as LinkIcon, EyeOff, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type EditableDept = {
  clientId: string;
  name: string;
  parent: string | null;
  description: string;
};

export type EditableEmp = {
  clientId: string;
  name: string;
  email: string;
  title: string;
  department: string;
  role: 'owner' | 'admin' | 'manager' | 'employee';
  accountMode: 'create' | 'bind' | 'none';
};

type Drafts = { departments: EditableDept[]; employees: EditableEmp[] };

const ROLES: Array<EditableEmp['role']> = ['owner', 'admin', 'manager', 'employee'];
const ACCOUNT_MODES: Array<{ mode: EditableEmp['accountMode']; icon: React.ElementType }> = [
  { mode: 'create', icon: KeyRound },
  { mode: 'bind', icon: LinkIcon },
  { mode: 'none', icon: EyeOff },
];

export function ImportPreview({
  drafts,
  onChange,
  onBack,
  onCommit,
  error,
  committing,
}: {
  drafts: Drafts;
  onChange: (next: Drafts) => void;
  onBack: () => void;
  onCommit: () => void;
  error: string | null;
  committing: boolean;
}) {
  const t = useTranslations('organization');
  const tCommon = useTranslations('common');

  const deptNames = useMemo(() => drafts.departments.map((d) => d.name), [drafts.departments]);

  function addDept() {
    const id = `d-${Date.now().toString(36)}`;
    onChange({
      ...drafts,
      departments: [...drafts.departments, { clientId: id, name: '', parent: null, description: '' }],
    });
  }
  function updateDept(clientId: string, patch: Partial<EditableDept>) {
    onChange({
      ...drafts,
      departments: drafts.departments.map((d) => (d.clientId === clientId ? { ...d, ...patch } : d)),
    });
  }
  function removeDept(clientId: string) {
    const removed = drafts.departments.find((d) => d.clientId === clientId);
    onChange({
      departments: drafts.departments.filter((d) => d.clientId !== clientId),
      // also strip employees assigned to the removed dept
      employees: drafts.employees.map((e) =>
        removed && e.department === removed.name ? { ...e, department: '' } : e
      ),
    });
  }

  function addEmp() {
    const id = `e-${Date.now().toString(36)}`;
    onChange({
      ...drafts,
      employees: [
        ...drafts.employees,
        {
          clientId: id,
          name: '',
          email: '',
          title: '',
          department: deptNames[0] ?? '',
          role: 'employee',
          accountMode: 'create',
        },
      ],
    });
  }
  function updateEmp(clientId: string, patch: Partial<EditableEmp>) {
    onChange({
      ...drafts,
      employees: drafts.employees.map((e) => (e.clientId === clientId ? { ...e, ...patch } : e)),
    });
  }
  function removeEmp(clientId: string) {
    onChange({ ...drafts, employees: drafts.employees.filter((e) => e.clientId !== clientId) });
  }

  // Step D batch-2 U8: surface specific missing fields instead of just
  // graying out the commit button — admins used to stare at "—" for half a
  // minute hunting for the empty cell. Collect (rowLabel, fieldLabel) pairs
  // and show the first 3 next to the button.
  const missingFields: { row: string; field: string }[] = [];
  drafts.departments.forEach((d, i) => {
    if (!d.name.trim()) missingFields.push({ row: t('deptRow', { n: i + 1 }), field: t('deptNameField') });
  });
  drafts.employees.forEach((e, i) => {
    const rowLabel = t('empRow', { n: i + 1, name: e.name.trim() || tCommon('empty') });
    if (!e.name.trim()) missingFields.push({ row: rowLabel, field: t('empNameField') });
    if (!e.email.trim()) missingFields.push({ row: rowLabel, field: t('empEmailField') });
    if (!e.title.trim()) missingFields.push({ row: rowLabel, field: t('empTitleField') });
    if (!e.department) missingFields.push({ row: rowLabel, field: t('empDeptField') });
  });

  const canCommit =
    drafts.departments.length > 0 &&
    drafts.employees.length > 0 &&
    missingFields.length === 0;

  return (
    <div className="mt-6 space-y-5">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">{t('previewTitle')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('previewSubtitle')}</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4 text-primary" strokeWidth={1.75} /> {t('departmentsSection')}
          </CardTitle>
          <Button size="sm" variant="outline" onClick={addDept}>
            <Plus className="size-3.5" strokeWidth={1.75} /> {t('addDepartment')}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">{t('colDeptName')}</th>
                <th className="px-3 py-2 text-left">{t('colParent')}</th>
                <th className="w-10 px-3 py-2 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {drafts.departments.map((d) => (
                <tr key={d.clientId} className="border-t">
                  <td className="px-3 py-2">
                    <Input
                      value={d.name}
                      onChange={(e) => updateDept(d.clientId, { name: e.target.value })}
                      className="h-8 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={d.parent ?? ''}
                      onChange={(e) => updateDept(d.clientId, { parent: e.target.value || null })}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">{t('parentNone')}</option>
                      {deptNames
                        .filter((n) => n && n !== d.name)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeDept(d.clientId)}
                      aria-label={t('remove')}
                      className="h-7 w-7 text-destructive"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.75} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="size-4 text-primary" strokeWidth={1.75} /> {t('employeesSection')}
          </CardTitle>
          <Button size="sm" variant="outline" onClick={addEmp}>
            <Plus className="size-3.5" strokeWidth={1.75} /> {t('addEmployee')}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">{t('colName')}</th>
                <th className="px-3 py-2 text-left">{t('colEmail')}</th>
                <th className="px-3 py-2 text-left">{t('colTitle')}</th>
                <th className="px-3 py-2 text-left">{t('colDepartment')}</th>
                <th className="px-3 py-2 text-left">{t('colRole')}</th>
                <th className="px-3 py-2 text-left">{t('colAccount')}</th>
                <th className="w-10 px-3 py-2 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {drafts.employees.map((e) => (
                <tr key={e.clientId} className="border-t align-top">
                  <td className="px-3 py-2">
                    <Input
                      value={e.name}
                      onChange={(ev) => updateEmp(e.clientId, { name: ev.target.value })}
                      className="h-8 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      value={e.email}
                      onChange={(ev) => updateEmp(e.clientId, { email: ev.target.value })}
                      className="h-8 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      value={e.title}
                      onChange={(ev) => updateEmp(e.clientId, { title: ev.target.value })}
                      className="h-8 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={e.department}
                      onChange={(ev) => updateEmp(e.clientId, { department: ev.target.value })}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      {deptNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={e.role}
                      onChange={(ev) =>
                        updateEmp(e.clientId, { role: ev.target.value as EditableEmp['role'] })
                      }
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm capitalize"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r} className="capitalize">
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <AccountModePicker
                      value={e.accountMode}
                      onChange={(mode) => updateEmp(e.clientId, { accountMode: mode })}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeEmp(e.clientId)}
                      aria-label={t('remove')}
                      className="h-7 w-7 text-destructive"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.75} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={onBack}>
          {t('backToInput')}
        </Button>
        <Button onClick={onCommit} disabled={!canCommit || committing}>
          {committing ? t('committing') : t('stashDraft')}
          {!committing ? <span className="ml-1 text-xs opacity-70">({drafts.employees.length})</span> : null}
        </Button>
      </div>

      {!canCommit ? (
        <div className="space-y-1 text-xs">
          {drafts.departments.length === 0 ? (
            <p className="inline-flex items-center gap-1.5 text-destructive">
              <Info className="size-3.5" strokeWidth={1.75} /> {t('noDepartments')}
            </p>
          ) : null}
          {drafts.employees.length === 0 ? (
            <p className="inline-flex items-center gap-1.5 text-destructive">
              <Info className="size-3.5" strokeWidth={1.75} /> {t('noEmployees')}
            </p>
          ) : null}
          {missingFields.length > 0 ? (
            <p className="inline-flex items-start gap-1.5 text-destructive">
              <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
              <span>
                {t('missingFieldsPrefix', { count: missingFields.length })}
                {missingFields.slice(0, 3).map((m, i) => (
                  <span key={i}>
                    {i > 0 ? '; ' : ' '}
                    {m.row} — {m.field}
                  </span>
                ))}
                {missingFields.length > 3 ? t('missingFieldsMore', { n: missingFields.length - 3 }) : null}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AccountModePicker({
  value,
  onChange,
}: {
  value: EditableEmp['accountMode'];
  onChange: (v: EditableEmp['accountMode']) => void;
}) {
  const t = useTranslations('organization');
  const labelFor = (m: EditableEmp['accountMode']) =>
    m === 'create' ? t('accountCreate') : m === 'bind' ? t('accountBind') : t('accountNone');
  const hintFor = (m: EditableEmp['accountMode']) =>
    m === 'create' ? t('accountCreateHint') : m === 'bind' ? t('accountBindHint') : t('accountNoneHint');
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        {ACCOUNT_MODES.map(({ mode, icon: Icon }) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChange(mode)}
            title={hintFor(mode)}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors',
              value === mode
                ? 'border-primary bg-primary/10 text-foreground'
                : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
            )}
          >
            <Icon className="size-3" strokeWidth={1.75} />
            {labelFor(mode)}
          </button>
        ))}
      </div>
    </div>
  );
}
