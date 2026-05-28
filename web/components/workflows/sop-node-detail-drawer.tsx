'use client';

import { useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Trash2,
  ShieldCheck,
  ArrowDownToLine,
  ArrowUpFromLine,
  Workflow as WorkflowIcon,
  GitFork,
  Shuffle,
  Play,
  Flag,
  Check,
  Beaker,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { SopNodeType } from '@/lib/db/schema/workflow';

/**
 * Node detail drawer — replaces the inline aside config UI.
 * ui.md §7.3.1.
 *
 * Renders ALL editable node properties (label / type subtype / assignedAgents
 * multi-select / timeout / input/output schema) plus incoming/outgoing edges
 * list. Click an adjacent edge's target → onJumpToNode switches the drawer to
 * the next node. Pure presentational; the editor owns state.
 */

export type DrawerNodeView = {
  id: string;
  type: SopNodeType;
  label: string;
  assignedAgentIds: string[];
  timeoutSeconds: number | undefined;
  inputSchema: unknown;
  outputSchema: unknown;
};

export type DrawerEdgeView = {
  id: string;
  source: string;
  target: string;
  label?: string;
  // Counterpart node label for the row caption
  counterpartLabel: string;
};

export type DrawerOrgAgent = {
  id: string;
  name: string;
  ownerName: string;
  status: string;
};

const TYPE_ICONS: Record<SopNodeType, { icon: React.ElementType; tone: string }> = {
  start: { icon: Play, tone: 'text-[color:var(--color-accent-green)]' },
  end: { icon: Flag, tone: 'text-[color:var(--color-accent-red)]' },
  serial: { icon: WorkflowIcon, tone: 'text-foreground' },
  parallel: { icon: GitFork, tone: 'text-[color:var(--color-accent-blue)]' },
  race: { icon: Shuffle, tone: 'text-[color:var(--color-accent-blue)]' },
  review_gate: { icon: ShieldCheck, tone: 'text-primary' },
  approval_gate: { icon: ShieldCheck, tone: 'text-primary' },
};

const TYPE_LABEL_KEYS: Record<SopNodeType, string> = {
  start: 'nodeStart',
  end: 'nodeEnd',
  serial: 'nodeSerial',
  parallel: 'nodeParallel',
  race: 'nodeRace',
  review_gate: 'nodeReviewGate',
  approval_gate: 'nodeApprovalGate',
};

export type SopNodeDetailDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  node: DrawerNodeView | null;
  incoming: DrawerEdgeView[];
  outgoing: DrawerEdgeView[];
  orgAgents: DrawerOrgAgent[];
  onLabelChange: (label: string) => void;
  onGateSubtypeChange: (subtype: 'review_gate' | 'approval_gate') => void;
  onAgentToggle: (agentId: string) => void;
  onTimeoutChange: (seconds: number | undefined) => void;
  onInputSchemaChange: (val: unknown) => void;
  onOutputSchemaChange: (val: unknown) => void;
  onDelete: () => void;
  onJumpToNode: (nodeId: string) => void;
  onEdgeLabelChange: (edgeId: string, label: string) => void;
};

export function SopNodeDetailDrawer(props: SopNodeDetailDrawerProps) {
  const {
    open,
    onOpenChange,
    node,
    incoming,
    outgoing,
    orgAgents,
    onLabelChange,
    onGateSubtypeChange,
    onAgentToggle,
    onTimeoutChange,
    onInputSchemaChange,
    onOutputSchemaChange,
    onDelete,
    onJumpToNode,
    onEdgeLabelChange,
  } = props;
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');

  const typeInfo = node ? TYPE_ICONS[node.type] : null;
  const typeLabelKey = node ? TYPE_LABEL_KEYS[node.type] : null;
  const Icon = typeInfo?.icon;
  const isGate = node?.type === 'review_gate' || node?.type === 'approval_gate';
  const isTerminal = node?.type === 'start' || node?.type === 'end';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-[480px]">
        {!node ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t('drawerNoSelection')}
          </div>
        ) : (
          <>
            <SheetHeader>
              <div className="flex items-center gap-2">
                {Icon ? <Icon className={cn('size-4', typeInfo?.tone)} strokeWidth={1.75} /> : null}
                <SheetTitle className="min-w-0 flex-1 truncate text-base">{node.label}</SheetTitle>
                <Badge variant="outline" className="capitalize">
                  {typeLabelKey ? t(typeLabelKey) : node.type}
                </Badge>
              </div>
              <SheetDescription>{t('drawerSubtitle')}</SheetDescription>
            </SheetHeader>

            <div className="space-y-6 p-6">
              {/* Section: Basics */}
              <Section title={t('drawerSectionBasics')}>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">{t('nodeLabel')}</label>
                  <Input
                    value={node.label}
                    onChange={(e) => onLabelChange(e.target.value)}
                    className="h-8 text-sm"
                    disabled={isTerminal}
                  />
                </div>

                {isGate ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">{t('gateSubtype')}</label>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant={node.type === 'review_gate' ? 'default' : 'outline'}
                        className="h-7 flex-1 text-xs"
                        onClick={() => onGateSubtypeChange('review_gate')}
                      >
                        {t('nodeReviewGate')}
                      </Button>
                      <Button
                        size="sm"
                        variant={node.type === 'approval_gate' ? 'default' : 'outline'}
                        className="h-7 flex-1 text-xs"
                        onClick={() => onGateSubtypeChange('approval_gate')}
                      >
                        {t('nodeApprovalGate')}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Section>

              {/* Section: Connections */}
              <Section title={t('drawerSectionConnections')}>
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <ArrowDownToLine className="size-3" strokeWidth={1.75} />
                    {t('drawerIncoming', { count: incoming.length })}
                  </p>
                  {incoming.length === 0 ? (
                    <p className="text-xs italic text-muted-foreground/60">{t('drawerNoIncoming')}</p>
                  ) : (
                    <ul className="space-y-1">
                      {incoming.map((e) => (
                        <EdgeRow
                          key={e.id}
                          edge={e}
                          counterpartId={e.source}
                          onJump={onJumpToNode}
                          onLabelChange={(lbl) => onEdgeLabelChange(e.id, lbl)}
                        />
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <ArrowUpFromLine className="size-3" strokeWidth={1.75} />
                    {t('drawerOutgoing', { count: outgoing.length })}
                  </p>
                  {outgoing.length === 0 ? (
                    <p className="text-xs italic text-muted-foreground/60">{t('drawerNoOutgoing')}</p>
                  ) : (
                    <ul className="space-y-1">
                      {outgoing.map((e) => (
                        <EdgeRow
                          key={e.id}
                          edge={e}
                          counterpartId={e.target}
                          onJump={onJumpToNode}
                          onLabelChange={(lbl) => onEdgeLabelChange(e.id, lbl)}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </Section>

              {/* Section: Execution */}
              {!isTerminal && (
                <Section title={t('drawerSectionExecution')}>
                  <AssignedAgentsPicker
                    selected={node.assignedAgentIds}
                    orgAgents={orgAgents}
                    onToggle={onAgentToggle}
                  />
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">{t('timeoutSeconds')}</label>
                    <Input
                      type="number"
                      min={0}
                      step={30}
                      value={node.timeoutSeconds ?? ''}
                      onChange={(e) => {
                        const v = e.target.value === '' ? undefined : Number(e.target.value);
                        onTimeoutChange(v);
                      }}
                      className="h-8 text-sm"
                      placeholder={t('timeoutPlaceholder')}
                    />
                  </div>
                </Section>
              )}

              {/* Section: Data contract */}
              {!isTerminal && (
                <Section title={t('drawerSectionContract')}>
                  <SchemaEditor
                    label={t('inputSchema')}
                    value={node.inputSchema}
                    onChange={onInputSchemaChange}
                    placeholder='{"fields": {...}}'
                  />
                  <SchemaEditor
                    label={t('outputSchema')}
                    value={node.outputSchema}
                    onChange={onOutputSchemaChange}
                    placeholder='{"fields": {...}}'
                  />
                </Section>
              )}

              {/* Section: Test (placeholder per ui.md §7.3.1 — V0.2) */}
              {!isTerminal && (
                <Section title={t('drawerSectionTest')}>
                  <div className="flex items-center gap-2 rounded-md border border-dashed bg-secondary/30 p-3">
                    <Beaker className="size-4 text-muted-foreground" strokeWidth={1.75} />
                    <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                      {t('drawerTestComingSoon')}
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      V0.2
                    </Badge>
                  </div>
                </Section>
              )}

              {/* Section: Delete */}
              {!isTerminal && (
                <Section title={t('drawerSectionDanger')}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-2 text-xs text-destructive"
                    onClick={onDelete}
                  >
                    <Trash2 className="size-3.5" strokeWidth={1.75} />
                    {tCommon('delete')}
                  </Button>
                </Section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function EdgeRow({
  edge,
  counterpartId,
  onJump,
  onLabelChange,
}: {
  edge: DrawerEdgeView;
  counterpartId: string;
  onJump: (nodeId: string) => void;
  onLabelChange: (label: string) => void;
}) {
  const t = useTranslations('workflows');
  return (
    <li className="rounded-md border bg-card p-2">
      <button
        type="button"
        onClick={() => onJump(counterpartId)}
        className="flex w-full items-center gap-1.5 text-left text-xs hover:text-primary"
      >
        <ChevronRight className="size-3 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <span className="truncate font-medium">{edge.counterpartLabel}</span>
      </button>
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {t('drawerEdgeLabel')}
        </span>
        <Input
          value={edge.label ?? ''}
          onChange={(e) => onLabelChange(e.target.value)}
          placeholder={t('drawerEdgeLabelPlaceholder')}
          maxLength={40}
          className="h-6 text-[11px]"
        />
      </div>
    </li>
  );
}

function AssignedAgentsPicker({
  selected,
  orgAgents,
  onToggle,
}: {
  selected: string[];
  orgAgents: DrawerOrgAgent[];
  onToggle: (agentId: string) => void;
}) {
  const t = useTranslations('workflows');
  const summaryText = useMemo(() => {
    if (selected.length === 0) return t('assignedEmpty');
    return selected
      .map((id) => orgAgents.find((a) => a.id === id)?.name ?? id.slice(0, 8))
      .join(', ');
  }, [selected, orgAgents, t]);

  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-medium text-muted-foreground">
        {t('assignedAgents')}
        {selected.length > 0 ? (
          <span className="ml-1 text-muted-foreground/70">({selected.length})</span>
        ) : null}
      </label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 w-full justify-between text-xs font-normal">
            <span className="truncate text-left">{summaryText}</span>
            <ChevronDown className="size-3 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 w-[300px] overflow-y-auto">
          {orgAgents.length === 0 ? (
            <div className="p-2 text-xs text-muted-foreground">{t('noAgents')}</div>
          ) : (
            orgAgents.map((a) => {
              const isSelected = selected.includes(a.id);
              return (
                <DropdownMenuItem
                  key={a.id}
                  onSelect={(e) => {
                    e.preventDefault();
                    onToggle(a.id);
                  }}
                  className="flex items-start gap-2"
                >
                  <span
                    className={cn(
                      'mt-0.5 inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm border',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/40'
                    )}
                  >
                    {isSelected ? <Check className="size-2.5" strokeWidth={2.5} /> : null}
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-medium">{a.name}</span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {a.ownerName} · {a.status}
                    </span>
                  </div>
                </DropdownMenuItem>
              );
            })
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function SchemaEditor({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: unknown;
  onChange: (val: unknown) => void;
  placeholder: string;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-medium text-muted-foreground">{label}</label>
      <textarea
        value={value === undefined ? '' : JSON.stringify(value, null, 2)}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw.trim() === '') {
            onChange(undefined);
            return;
          }
          try {
            onChange(JSON.parse(raw));
          } catch {
            // Invalid JSON — keep typing, don't push to state.
          }
        }}
        className="h-28 w-full rounded-md border bg-background p-2 font-mono text-[10px]"
        placeholder={placeholder}
      />
    </div>
  );
}
