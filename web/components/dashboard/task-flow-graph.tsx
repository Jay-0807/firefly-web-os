'use client';

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  ReactFlowProvider,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import { Bot } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { useEventStream } from '@/lib/use-event-stream';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';

type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_submit'
  | 'under_review'
  | 'returned'
  | 'completed'
  | 'escalated'
  | 'cancelled';

type FlowNode = {
  id: string;
  title: string;
  status: TaskStatus;
  reviewStatus: string | null;
  reviewRounds: number;
  parentTaskId: string | null;
  owner: { name: string; title: string | null; avatarUrl: string | null } | null;
  assignee: { name: string; status: 'draft' | 'active' | 'paused' | 'archived' } | null;
  createdAt: string;
};

type FlowPayload = {
  nodes: FlowNode[];
  edges: Array<{ id: string; source: string; target: string }>;
};

// Round 2: time range exposed to parent for single source of truth.
export type TaskFlowRange = '24h' | '7d' | '30d';

const NODE_WIDTH = 260;
const NODE_HEIGHT = 112;

const STATUS_TONE: Record<TaskStatus, { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'destructive' | 'outline' | 'secondary' }> = {
  pending: { label: 'Pending', variant: 'outline' },
  in_progress: { label: 'In progress', variant: 'info' },
  awaiting_submit: { label: 'Awaiting submit', variant: 'warning' },
  under_review: { label: 'Under review', variant: 'warning' },
  returned: { label: 'Returned', variant: 'destructive' },
  completed: { label: 'Completed', variant: 'success' },
  escalated: { label: 'Escalated', variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
};

function layoutWithDagre(nodes: Node[], edges: Edge[]): Node[] {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 30, ranksep: 60 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_WIDTH, height: NODE_HEIGHT }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return nodes.map((n) => {
    const pos = g.node(n.id);
    return { ...n, position: { x: pos.x - NODE_WIDTH / 2, y: pos.y - NODE_HEIGHT / 2 } };
  });
}

type TaskNodeData = FlowNode;

function TaskNode({ data }: NodeProps<Node<TaskNodeData>>) {
  const t = useTranslations('dashboard');
  const tone = STATUS_TONE[data.status];
  // Highlight tasks that require a human action (audited: matches legend text).
  const pulseActive = data.status === 'under_review' || data.status === 'awaiting_submit';
  // Round 2 P1 #8: replace `r{N}` with human-readable "· N rounds".
  const roundsText =
    data.reviewRounds > 0
      ? data.reviewRounds === 1
        ? t('taskFlowRoundsOne')
        : t('taskFlowRoundsMany', { count: data.reviewRounds })
      : null;
  return (
    <div
      className={cn(
        'w-[260px] rounded-md border bg-card px-3 py-2 shadow-xs',
        pulseActive && 'border-primary'
      )}
    >
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !bg-primary" />
      <div className="flex items-center justify-between gap-2">
        <Badge variant={tone.variant}>{tone.label}</Badge>
        {roundsText ? <span className="text-[11px] text-muted-foreground">{roundsText}</span> : null}
      </div>
      <div className="mt-1.5 truncate text-sm font-medium">{data.title}</div>
      <div className="mt-1.5 flex items-center gap-2">
        {data.owner ? (
          <AgentAvatar
            employeeName={data.owner.name}
            employeeAvatarUrl={data.owner.avatarUrl}
            size="sm"
            agentStatus={data.assignee?.status ?? 'draft'}
          />
        ) : (
          <div className="size-7 rounded-full bg-muted" />
        )}
        <div className="min-w-0 flex-1 text-xs">
          <div className="truncate">{data.owner?.name ?? 'Unassigned'}</div>
          <div className="truncate text-muted-foreground inline-flex items-center gap-1">
            <Bot className="size-3" strokeWidth={1.75} />
            {data.assignee?.name ?? 'No agent'}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !bg-primary" />
    </div>
  );
}

// Step D batch-2 P2: memo so dashboard polling refreshes don't re-render
// every task node when only the task list changes.
const MemoTaskNode = memo(TaskNode);
const NODE_TYPES = { task: MemoTaskNode };

export function TaskFlowGraph({
  range,
  onRangeChange,
}: {
  range: TaskFlowRange;
  onRangeChange: (r: TaskFlowRange) => void;
}) {
  const t = useTranslations('dashboard');
  return (
    <Card className="h-[580px]">
      <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
        <CardTitle className="text-base">{t('taskFlowTitle')}</CardTitle>
        {/* Round 2 P0 #3: time range switcher replaces hard-coded 7-day window. */}
        <Tabs value={range} onValueChange={(v) => onRangeChange(v as TaskFlowRange)}>
          <TabsList className="h-7">
            <TabsTrigger value="24h" className="h-5 px-2 text-[11px]">
              {t('taskFlowRange24h')}
            </TabsTrigger>
            <TabsTrigger value="7d" className="h-5 px-2 text-[11px]">
              {t('taskFlowRange7d')}
            </TabsTrigger>
            <TabsTrigger value="30d" className="h-5 px-2 text-[11px]">
              {t('taskFlowRange30d')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="flex h-[510px] flex-col p-0">
        <div className="flex-1">
          <ReactFlowProvider>
            <TaskFlowGraphInner range={range} />
          </ReactFlowProvider>
        </div>
        {/* Round 2 P1 #8: legend explains highlighted border + rounds. */}
        <div className="flex shrink-0 items-center justify-start gap-4 border-t bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm border border-primary bg-primary/10" aria-hidden />
            {t('taskFlowLegendHighlight')}
          </span>
          <span>{t('taskFlowLegendRounds')}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function TaskFlowGraphInner({ range }: { range: TaskFlowRange }) {
  const t = useTranslations('dashboard');
  const [payload, setPayload] = useState<FlowPayload>({ nodes: [], edges: [] });

  const load = useCallback(async () => {
    try {
      const data = await api.get<FlowPayload>(`/api/dashboard/task-flow?range=${range}`);
      setPayload(data);
    } catch {
      /* non-fatal: dashboard chart silently keeps the last good payload */
    }
  }, [range]);

  useEffect(() => void load(), [load]);

  useEventStream(['task', 'review'], (evt) => {
    if (evt.startsWith('task.') || evt.startsWith('review.')) void load();
  });

  const { nodes, edges } = useMemo(() => {
    const baseNodes: Node[] = payload.nodes.map((n) => ({
      id: n.id,
      type: 'task',
      position: { x: 0, y: 0 },
      data: n,
    }));
    const baseEdges: Edge[] = payload.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      animated: true,
      style: { strokeWidth: 1.5 },
    }));
    return { nodes: layoutWithDagre(baseNodes, baseEdges), edges: baseEdges };
  }, [payload]);

  if (payload.nodes.length === 0) {
    const emptyKey =
      range === '24h' ? 'taskFlowEmpty24h' : range === '30d' ? 'taskFlowEmpty30d' : 'taskFlowEmpty7d';
    return (
      <div className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
        <div className="max-w-md px-6">
          <p className="font-medium text-foreground">{t(emptyKey)}</p>
          <p className="text-xs">{t('taskFlowEmptyBody')}</p>
        </div>
      </div>
    );
  }

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      fitView
      proOptions={{ hideAttribution: true }}
      defaultEdgeOptions={{
        type: 'smoothstep',
        style: { strokeWidth: 1.5, stroke: 'var(--color-firefly-gray-mid)' },
      }}
    >
      <Background gap={24} color="rgba(176, 174, 165, 0.2)" />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
