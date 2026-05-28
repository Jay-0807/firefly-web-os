'use client';

import { Import, Save, Loader2, Network, Briefcase, AlertTriangle, Sparkles, ScrollText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

export type OrgToolbarProps = {
  view: 'department' | 'project';
  onViewChange: (v: 'department' | 'project') => void;
  projects: Array<{ id: string; name: string; status: string }>;
  activeProjectId: string | null;
  onProjectChange: (id: string | null) => void;
  isDirty: boolean;
  dirtyCount: number;
  saveStatus: SaveStatus;
  onSave: () => void;
  onReimport: () => void;
  /** True when the org has at least one saved employee (otherwise auto-assign is meaningless). */
  hasSavedEmployees?: boolean;
  /** Open the SkillInitDialog. */
  onAutoAssignSkills?: () => void;
  /** Open the PromptInitDialog (system prompt auto-init). */
  onAutoInitPrompts?: () => void;
};

/**
 * Sticky toolbar at the top of /organization. Jobs critique §2.1 (P1): the page
 * header was merged into this bar — the serif title lives on the left, commands
 * on the right. Single command bar, no double stack.
 */
export function OrgToolbar({
  view,
  onViewChange,
  projects,
  activeProjectId,
  onProjectChange,
  isDirty,
  dirtyCount,
  saveStatus,
  onSave,
  onReimport,
  hasSavedEmployees = false,
  onAutoAssignSkills,
  onAutoInitPrompts,
}: OrgToolbarProps) {
  const t = useTranslations('organization');
  const tCommon = useTranslations('common');
  const activeProjects = projects.filter((p) => p.status !== 'archived');

  const saving = saveStatus === 'saving';
  // While saving, the button MUST be disabled — guards against rapid double
  // clicks producing two save requests (contract C6).
  const saveDisabled = saving || !isDirty;

  return (
    <div className="flex h-14 flex-wrap items-center gap-2 border-b bg-card px-4">
      <div className="mr-2 min-w-0">
        <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
        <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="mx-1 h-6 w-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        onClick={onReimport}
        className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <Import className="size-3.5" strokeWidth={1.75} /> {t('toolbarReimport')}
      </Button>

      {/*
       * Auto-assign skills (W1 completion, see ideation §6 drift). Disabled
       * when isDirty=true because we need real agent.id values from the DB
       * to bind skills — and isDirty means the user still has draft rows
       * without DB-backed agents. Also disabled when there are no saved
       * employees yet (nothing to assign to).
       */}
      {onAutoAssignSkills ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onAutoAssignSkills}
          disabled={isDirty || !hasSavedEmployees}
          className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          title={
            isDirty
              ? t('autoSkillsDisabledDirty')
              : !hasSavedEmployees
              ? t('autoSkillsDisabledEmpty')
              : t('autoSkillsButton')
          }
        >
          <Sparkles className="size-3.5" strokeWidth={1.75} /> {t('autoSkillsButton')}
        </Button>
      ) : null}

      {/*
       * Auto-init system prompts (companion to skill init, see ui.md §6.11).
       * Same disabled rules as the skill button — both need DB-backed agents
       * to write to.
       */}
      {onAutoInitPrompts ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onAutoInitPrompts}
          disabled={isDirty || !hasSavedEmployees}
          className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          title={
            isDirty
              ? t('autoPromptsDisabledDirty')
              : !hasSavedEmployees
              ? t('autoPromptsDisabledEmpty')
              : t('autoPromptsButton')
          }
        >
          <ScrollText className="size-3.5" strokeWidth={1.75} /> {t('autoPromptsButton')}
        </Button>
      ) : null}

      <div className="mx-1 h-5 w-px bg-border" />

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onViewChange('department')}
        className={cn(
          'h-7 gap-1.5 text-xs',
          view === 'department' ? 'bg-secondary text-foreground' : 'text-muted-foreground'
        )}
      >
        <Network className="size-3.5" strokeWidth={1.75} /> {t('viewDepartment')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onViewChange('project')}
        className={cn(
          'h-7 gap-1.5 text-xs',
          view === 'project' ? 'bg-secondary text-foreground' : 'text-muted-foreground'
        )}
      >
        <Briefcase className="size-3.5" strokeWidth={1.75} /> {t('viewProject')}
      </Button>

      {view === 'project' && activeProjects.length > 0 ? (
        <select
          className="ml-1 h-7 rounded-md border border-input bg-background px-2 text-xs"
          value={activeProjectId ?? ''}
          onChange={(e) => onProjectChange(e.target.value || null)}
        >
          {activeProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      ) : null}
      {view === 'project' && activeProjects.length === 0 ? (
        <span className="ml-1 text-xs text-muted-foreground">{t('noProjectsHint')}</span>
      ) : null}

      <div className="flex-1" />

      {isDirty ? (
        <Badge variant="warning" className="gap-1">
          <AlertTriangle className="size-3" strokeWidth={1.75} />
          {t('toolbarUnsavedCount', { count: dirtyCount })}
        </Badge>
      ) : null}

      <Button
        size="sm"
        variant={isDirty ? 'default' : 'outline'}
        onClick={onSave}
        disabled={saveDisabled}
        className="h-7 gap-1.5 text-xs"
        aria-busy={saving}
      >
        {saving ? (
          <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
        ) : (
          <Save className="size-3.5" strokeWidth={1.75} />
        )}
        {saving ? tCommon('saving') : t('toolbarSave')}
      </Button>
    </div>
  );
}
