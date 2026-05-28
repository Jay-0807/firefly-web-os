'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ReactFlow,
  Background,
  Controls,
  ReactFlowProvider,
  Handle,
  Position,
  addEdge,
  useEdgesState,
  useNodesState,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Save,
  Send,
  Workflow as WorkflowIcon,
  GitFork,
  Shuffle,
  ShieldCheck,
  Play,
  Flag,
  Undo2,
  Redo2,
  CircleDashed,
  Loader2,
  CircleCheckBig,
  XCircle,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { api, ApiClientError } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { cn } from '@/lib/utils';
import type { SopGraph, SopNodeType } from '@/lib/db/schema/workflow';
import { validateDag, wouldCreateCycle, summarizeIssues } from '@/lib/sop/dag-validation';
import {
  SopNodeDetailDrawer,
  type DrawerEdgeView,
  type DrawerNodeView,
  type DrawerOrgAgent,
} from './sop-node-detail-drawer';
import { SopEdge } from './sop-edge';

type EditorSop = {
  id: string;
  name: string;
  description: string | null;
  version: number;
  status: 'draft' | 'published' | 'archived';
  graph: SopGraph;
};

type SopNodeData = {
  label: string;
  assignedAgentIds?: string[];
  timeoutSeconds?: number;
  inputSchema?: unknown;
  outputSchema?: unknown;
  /** Runtime state from /api/sops/:id/runtime — injected by the editor shell. */
  runtime?: NodeRuntime | null;
  /** Click handler for failed nodes; wired by the editor shell. */
  onRuntimeClick?: (nodeId: string) => void;
};

type SopEdgeData = {
  label?: string;
  onLabelChange?: (next: string) => void;
};

type NodeRuntime = {
  status: 'idle' | 'pending' | 'running' | 'success' | 'failed';
  latestTaskId: string | null;
  latestTaskTitle: string | null;
  errorMessage: string | null;
  totalCount: number;
};

type GateSubtype = 'review_gate' | 'approval_gate';

const TYPE_ICONS: Record<SopNodeType, { icon: React.ElementType; tone: string }> = {
  start: { icon: Play, tone: 'text-[color:var(--color-accent-green)]' },
  end: { icon: Flag, tone: 'text-[color:var(--color-accent-red)]' },
  serial: { icon: WorkflowIcon, tone: 'text-foreground' },
  parallel: { icon: GitFork, tone: 'text-[color:var(--color-accent-blue)]' },
  race: { icon: Shuffle, tone: 'text-[color:var(--color-accent-blue)]' },
  review_gate: { icon: ShieldCheck, tone: 'text-primary' },
  approval_gate: { icon: ShieldCheck, tone: 'text-primary' },
};

const TYPE_I18N_KEYS: Record<SopNodeType, string> = {
  start: 'nodeStart',
  end: 'nodeEnd',
  serial: 'nodeSerial',
  parallel: 'nodeParallel',
  race: 'nodeRace',
  review_gate: 'nodeReviewGate',
  approval_gate: 'nodeApprovalGate',
};

const PALETTE_DESC_KEYS: Record<SopNodeType, string> = {
  start: 'descStart',
  end: 'descEnd',
  serial: 'descSerial',
  parallel: 'descParallel',
  race: 'descRace',
  review_gate: 'descReviewGate',
  approval_gate: 'descApprovalGate',
};

const RUNTIME_STYLES: Record<
  NodeRuntime['status'],
  { border: string; ring: string; dot: string; icon: React.ElementType; label: string }
> = {
  idle: { border: '', ring: '', dot: 'bg-muted-foreground/40', icon: CircleDashed, label: 'runtimeIdle' },
  pending: {
    border: 'border-[color:var(--color-accent-blue)]',
    ring: 'ring-[color:var(--color-accent-blue)]/40',
    dot: 'bg-[color:var(--color-accent-blue)]',
    icon: CircleDashed,
    label: 'runtimePending',
  },
  running: {
    border: 'border-[color:var(--color-accent-blue)]',
    ring: 'ring-[color:var(--color-accent-blue)]/60',
    dot: 'bg-[color:var(--color-accent-blue)] animate-pulse',
    icon: Loader2,
    label: 'runtimeRunning',
  },
  success: {
    border: 'border-[color:var(--color-accent-green)]',
    ring: 'ring-[color:var(--color-accent-green)]/40',
    dot: 'bg-[color:var(--color-accent-green)]',
    icon: CircleCheckBig,
    label: 'runtimeSuccess',
  },
  failed: {
    border: 'border-[color:var(--color-accent-red)]',
    ring: 'ring-[color:var(--color-accent-red)]/50',
    dot: 'bg-[color:var(--color-accent-red)]',
    icon: XCircle,
    label: 'runtimeFailed',
  },
};

function SopNode({ data, type, id }: NodeProps<Node<SopNodeData>>) {
  const t = useTranslations('workflows');
  const nodeType = (type ?? 'serial') as SopNodeType;
  const { icon: Icon, tone } = TYPE_ICONS[nodeType];
  const label = t(TYPE_I18N_KEYS[nodeType]);
  const isGate = nodeType === 'review_gate' || nodeType === 'approval_gate';
  const isTerminal = nodeType === 'start' || nodeType === 'end';
  const runtime = data.runtime ?? null;
  const runtimeStatus = runtime?.status ?? 'idle';
  const runtimeStyle = RUNTIME_STYLES[runtimeStatus];
  const RuntimeIcon = runtimeStyle.icon;
  const canClickRuntime = runtimeStatus === 'failed' && data.onRuntimeClick;
  return (
    <div
      className={cn(
        'min-w-[160px] rounded-md border bg-card px-3 py-2 shadow-xs transition-colors',
        isGate && 'border-primary border-2',
        isTerminal && 'bg-secondary/80',
        runtimeStatus !== 'idle' && runtimeStyle.border,
        runtimeStatus !== 'idle' && 'ring-2',
        runtimeStatus !== 'idle' && runtimeStyle.ring,
        canClickRuntime && 'cursor-pointer'
      )}
      onClick={(e) => {
        if (canClickRuntime) {
          e.stopPropagation();
          data.onRuntimeClick?.(id);
        }
      }}
    >
      {nodeType !== 'start' ? <Handle type="target" position={Position.Top} className="!h-2 !w-2 !bg-primary" /> : null}
      <div className="flex items-center gap-2">
        <Icon className={cn('size-3.5', tone)} strokeWidth={1.75} />
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
        {runtimeStatus !== 'idle' ? (
          <span className="ml-auto flex items-center gap-1">
            <RuntimeIcon
              className={cn(
                'size-3',
                runtimeStatus === 'running' && 'animate-spin',
                runtimeStatus === 'success' && 'text-[color:var(--color-accent-green)]',
                runtimeStatus === 'failed' && 'text-[color:var(--color-accent-red)]',
                (runtimeStatus === 'pending' || runtimeStatus === 'running') && 'text-[color:var(--color-accent-blue)]'
              )}
              strokeWidth={1.75}
            />
            <span className={cn('inline-block size-1.5 rounded-full', runtimeStyle.dot)} />
          </span>
        ) : null}
      </div>
      <div className="mt-1 text-sm font-medium">{data.label}</div>
      {(data.assignedAgentIds?.length ?? 0) > 0 ? (
        <div className="mt-1 text-xs text-muted-foreground">
          {data.assignedAgentIds!.length} {t('agentsSuffix')}
        </div>
      ) : null}
      {runtimeStatus === 'failed' && runtime?.errorMessage ? (
        <div className="mt-1 truncate text-xs text-[color:var(--color-accent-red)]" title={runtime.errorMessage}>
          {runtime.errorMessage}
        </div>
      ) : null}
      {nodeType !== 'end' ? <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !bg-primary" /> : null}
    </div>
  );
}

// Step D batch-2 P2: memo the node component so the 8s runtime poll +
// setRuntime doesn't re-render every node when only `runtime`/`onRuntimeClick`
// change. With memo + stable data prop, only nodes whose data actually
// changed re-render.
const MemoSopNode = memo(SopNode);

const NODE_TYPES: Record<string, React.ComponentType<NodeProps<Node<SopNodeData>>>> = {
  start: MemoSopNode,
  end: MemoSopNode,
  serial: MemoSopNode,
  parallel: MemoSopNode,
  race: MemoSopNode,
  review_gate: MemoSopNode,
  approval_gate: MemoSopNode,
};

const EDGE_TYPES = {
  sop: SopEdge,
};

const ADDABLE_TYPES: SopNodeType[] = ['serial', 'parallel', 'race'];

export function SopEditor({ sop }: { sop: EditorSop }) {
  return (
    <ReactFlowProvider>
      <SopEditorInner sop={sop} />
    </ReactFlowProvider>
  );
}

function SopEditorInner({ sop }: { sop: EditorSop }) {
  const router = useRouter();
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');

  const initialNodes = useMemo<Node<SopNodeData>[]>(
    () =>
      sop.graph.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: {
          label: n.data.label,
          assignedAgentIds: n.data.assignedAgentIds,
          timeoutSeconds:
            typeof n.data.config?.timeoutSeconds === 'number'
              ? (n.data.config.timeoutSeconds as number)
              : undefined,
          inputSchema: n.data.inputSchema,
          outputSchema: n.data.outputSchema,
        },
      })),
    [sop.graph.nodes]
  );
  const initialEdges = useMemo<Edge<SopEdgeData>[]>(
    () =>
      sop.graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'sop',
        data: { label: e.label },
      })),
    [sop.graph.edges]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<SopNodeData>>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<SopEdgeData>>(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [name, setName] = useState(sop.name);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [runtime, setRuntime] = useState<Record<string, NodeRuntime>>({});
  const [failureDetailNodeId, setFailureDetailNodeId] = useState<string | null>(null);

  const [orgAgents, setOrgAgents] = useState<DrawerOrgAgent[]>([]);

  const [invalidNodeIds, setInvalidNodeIds] = useState<Set<string>>(new Set());

  function snapshotHash(ns: Node<SopNodeData>[], es: Edge<SopEdgeData>[], nameValue: string) {
    return JSON.stringify({
      name: nameValue,
      nodes: ns.map((n) => [
        n.id,
        n.type,
        n.data.label,
        (n.data.assignedAgentIds ?? []).join(','),
        n.data.timeoutSeconds ?? null,
        JSON.stringify(n.data.inputSchema ?? null),
        JSON.stringify(n.data.outputSchema ?? null),
      ]),
      edges: es.map((e) => [e.id, e.source, e.target, e.data?.label ?? '']),
    });
  }
  const [savedHash, setSavedHash] = useState(() => snapshotHash(initialNodes, initialEdges, sop.name));
  const currentHash = snapshotHash(nodes, edges, name);
  const isDirty = currentHash !== savedHash;

  type HistoryEntry = { nodes: Node<SopNodeData>[]; edges: Edge<SopEdgeData>[]; name: string };
  const historyRef = useRef<{ past: HistoryEntry[]; future: HistoryEntry[] }>({ past: [], future: [] });
  const [, forceHistoryTick] = useState(0);

  const pushHistory = useCallback((snapshot: HistoryEntry) => {
    historyRef.current.past.push(snapshot);
    if (historyRef.current.past.length > 50) historyRef.current.past.shift();
    historyRef.current.future = [];
    forceHistoryTick((n) => n + 1);
  }, []);

  const canUndo = historyRef.current.past.length > 0;
  const canRedo = historyRef.current.future.length > 0;

  function undo() {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    historyRef.current.future.push({ nodes, edges, name });
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setName(prev.name);
    forceHistoryTick((n) => n + 1);
  }
  function redo() {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push({ nodes, edges, name });
    setNodes(next.nodes);
    setEdges(next.edges);
    setName(next.name);
    forceHistoryTick((n) => n + 1);
  }

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, name]);

  // Keyboard shortcuts on the canvas: Delete/Backspace → confirm-delete the
  // selected node (reuses the existing ConfirmDialog flow); Ctrl/Cmd+D →
  // duplicate the selected node with +40px offset. Inputs/textareas/
  // contentEditable elements are ignored so typing isn't hijacked.
  useEffect(() => {
    const isEditableTarget = () => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el.isContentEditable) return true;
      return false;
    };
    const handler = (e: KeyboardEvent) => {
      if (isEditableTarget()) return;
      // Skip if the delete-confirm dialog (or any modal) is already open —
      // the dialog handles its own Enter/Escape semantics.
      if (deleteConfirmOpen) return;
      // Resolve target node: prefer the editor-tracked selectedId (set by
      // node-click → drawer flow), then fall back to ReactFlow's intrinsic
      // selection state so users can also drag-select before pressing Del.
      const targetId = selectedId ?? nodes.find((n) => n.selected)?.id ?? null;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!targetId) return;
        if (targetId === 'start' || targetId === 'end') return;
        e.preventDefault();
        if (!selectedId) setSelectedId(targetId);
        setDeleteConfirmOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (!targetId) return;
        const source = nodes.find((n) => n.id === targetId);
        if (!source) return;
        // start/end are singletons — never duplicate them.
        if (source.type === 'start' || source.type === 'end') return;
        // Prevent browser's "bookmark this page" default.
        e.preventDefault();
        pushHistory({ nodes, edges, name });
        const sourceType = (source.type ?? 'serial') as SopNodeType;
        const newId = `${sourceType}-${Date.now().toString(36)}`;
        const newNode: Node<SopNodeData> = {
          id: newId,
          type: source.type,
          position: { x: source.position.x + 40, y: source.position.y + 40 },
          data: {
            label: source.data.label,
            assignedAgentIds: source.data.assignedAgentIds ? [...source.data.assignedAgentIds] : undefined,
            timeoutSeconds: source.data.timeoutSeconds,
            inputSchema: source.data.inputSchema,
            outputSchema: source.data.outputSchema,
          },
        };
        setNodes((ns) => [...ns, newNode]);
        setSelectedId(newId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, deleteConfirmOpen, nodes, edges, name]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get<{
          nodes?: Array<{ employee: { name: string }; agent: { id: string; name: string; status: string } | null }>;
        }>('/api/org/tree');
        if (cancelled) return;
        const ags: DrawerOrgAgent[] =
          data?.nodes
            ?.filter((n) => n.agent)
            .map((n) => ({
              id: n.agent!.id,
              name: n.agent!.name,
              ownerName: n.employee.name,
              status: n.agent!.status,
            })) ?? [];
        setOrgAgents(ags);
      } catch {
        /* non-fatal */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      if (document.visibilityState === 'hidden') return;
      try {
        const data = await api.get<{ nodes?: Record<string, NodeRuntime> }>(`/api/sops/${sop.id}/runtime`);
        if (cancelled) return;
        setRuntime(data?.nodes ?? {});
      } catch {
        /* non-fatal */
      }
    }
    void tick();
    const iv = window.setInterval(tick, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(iv);
    };
  }, [sop.id]);

  const onRuntimeClick = useCallback((nodeId: string) => {
    setSelectedId(nodeId);
    setFailureDetailNodeId(nodeId);
  }, []);

  // Edge label change handler — written into the edge's `data.label` and
  // tracked by the snapshot hash so save lifts it into the SopGraph.
  const onEdgeLabelChange = useCallback(
    (edgeId: string, label: string) => {
      const trimmed = label.trim();
      pushHistory({ nodes, edges, name });
      setEdges((es) =>
        es.map((e) =>
          e.id === edgeId ? { ...e, data: { ...e.data, label: trimmed === '' ? undefined : trimmed } } : e
        )
      );
    },
    [setEdges, pushHistory, nodes, edges, name]
  );

  // Inject runtime + invalid-highlight + edge-label-change handler into props.
  const displayNodes = useMemo(
    () =>
      nodes.map((n) => {
        const isInvalid = invalidNodeIds.has(n.id);
        return {
          ...n,
          data: {
            ...n.data,
            runtime: runtime[n.id] ?? null,
            onRuntimeClick,
          },
          className: cn(n.className, isInvalid && 'sop-node--invalid'),
        };
      }),
    [nodes, runtime, onRuntimeClick, invalidNodeIds]
  );

  const displayEdges = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        data: {
          ...e.data,
          onLabelChange: (next: string) => onEdgeLabelChange(e.id, next),
        },
      })),
    [edges, onEdgeLabelChange]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target) return;
      const graphForCheck = {
        nodes: nodes.map((n) => ({
          id: n.id,
          type: (n.type ?? 'serial') as SopNodeType,
          position: n.position,
          data: { label: n.data.label },
        })),
        edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
      };
      if (wouldCreateCycle(graphForCheck, conn.source, conn.target)) {
        toast.error(t('cycleBlocked'), { description: t('cycleBlockedDesc') });
        return;
      }
      pushHistory({ nodes, edges, name });
      setEdges((es) => addEdge({ ...conn, type: 'sop' }, es));
    },
    [setEdges, pushHistory, nodes, edges, name, t]
  );

  function addNode(type: SopNodeType) {
    pushHistory({ nodes, edges, name });
    const id = `${type}-${Date.now().toString(36)}`;
    const position = { x: 160, y: 160 + nodes.length * 20 };
    const label = t(TYPE_I18N_KEYS[type]);
    setNodes((ns) => [...ns, { id, type, position, data: { label } }]);
  }

  function doDeleteSelected() {
    if (!selectedId) return;
    if (selectedId === 'start' || selectedId === 'end') return;
    pushHistory({ nodes, edges, name });
    setNodes((ns) => ns.filter((n) => n.id !== selectedId));
    setEdges((es) => es.filter((e) => e.source !== selectedId && e.target !== selectedId));
    setSelectedId(null);
    setDrawerOpen(false);
    setDeleteConfirmOpen(false);
  }

  function updateSelectedField<K extends keyof SopNodeData>(field: K, value: SopNodeData[K]) {
    if (!selectedId) return;
    pushHistory({ nodes, edges, name });
    setNodes((ns) =>
      ns.map((n) => (n.id === selectedId ? { ...n, data: { ...n.data, [field]: value } } : n))
    );
  }

  function updateSelectedLabel(label: string) {
    if (!selectedId) return;
    const current = nodes.find((n) => n.id === selectedId);
    if (
      current &&
      current.data.label !== label &&
      historyRef.current.past[historyRef.current.past.length - 1]?.nodes.find((n) => n.id === selectedId)?.data.label !==
        current.data.label
    ) {
      pushHistory({ nodes, edges, name });
    }
    setNodes((ns) => ns.map((n) => (n.id === selectedId ? { ...n, data: { ...n.data, label } } : n)));
  }

  function toggleAgentAssignment(agentId: string) {
    if (!selectedId) return;
    const current = nodes.find((n) => n.id === selectedId);
    if (!current) return;
    const assigned = current.data.assignedAgentIds ?? [];
    const next = assigned.includes(agentId)
      ? assigned.filter((a) => a !== agentId)
      : [...assigned, agentId];
    updateSelectedField('assignedAgentIds', next);
  }

  function changeGateSubtype(subtype: GateSubtype) {
    if (!selectedId) return;
    pushHistory({ nodes, edges, name });
    setNodes((ns) => ns.map((n) => (n.id === selectedId ? { ...n, type: subtype } : n)));
  }

  async function save(opts?: { silent?: boolean }) {
    if (saving) return false;
    setSaving(true);
    const graph: SopGraph = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: (n.type ?? 'serial') as SopNodeType,
        position: n.position,
        data: {
          label: n.data.label,
          assignedAgentIds: n.data.assignedAgentIds,
          config: n.data.timeoutSeconds !== undefined ? { timeoutSeconds: n.data.timeoutSeconds } : undefined,
          inputSchema: n.data.inputSchema,
          outputSchema: n.data.outputSchema,
        },
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.data?.label,
      })),
    };
    try {
      await api.patch(`/api/sops/${sop.id}`, { name, graph });
      setSavedHash(snapshotHash(nodes, edges, name));
      if (!opts?.silent) toast.success(t('saveSuccess'));
      router.refresh();
      return true;
    } catch (e) {
      toast.error(t('saveError'), { description: tErr(humanizeError(e)) });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    if (publishing) return;
    const graph = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: (n.type ?? 'serial') as SopNodeType,
        position: n.position,
        data: { label: n.data.label },
      })),
      edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
    };
    const v = validateDag(graph);
    if (!v.ok) {
      const bad = new Set<string>();
      for (const issue of v.issues) for (const id of issue.nodeIds) bad.add(id);
      setInvalidNodeIds(bad);
      toast.error(t('publishValidationTitle'), { description: summarizeIssues(v.issues) });
      return;
    }
    setInvalidNodeIds(new Set());

    setPublishing(true);
    const saved = await save({ silent: true });
    if (!saved) {
      setPublishing(false);
      return;
    }
    try {
      await api.post(`/api/sops/${sop.id}/publish`);
      toast.success(t('publishSuccess'));
      router.refresh();
    } catch (e) {
      // Server publish-validation responses carry their failing nodeIds in
      // `error.details.issues`; surface that as the dimmed-node UX before
      // we fall through to the generic humanized toast.
      if (e instanceof ApiClientError) {
        const details = e.details as { issues?: Array<{ nodeIds: string[] }> } | undefined;
        const serverBad = new Set<string>();
        for (const issue of details?.issues ?? []) for (const id of issue.nodeIds) serverBad.add(id);
        if (serverBad.size > 0) setInvalidNodeIds(serverBad);
      }
      toast.error(t('publishError'), { description: tErr(humanizeError(e)) });
    } finally {
      setPublishing(false);
    }
  }

  // Drawer projection helpers ------------------------------------------------
  // Step D batch-2 P7: index nodes / edges once per nodes/edges change so
  // every render path lookup is O(1) instead of O(n) array scan. The 8s
  // runtime poll + 100+ node SOPs made `nodes.find` a real hot path.
  const nodesById = useMemo(() => {
    const m = new Map<string, (typeof nodes)[number]>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);
  const edgesBySource = useMemo(() => {
    const m = new Map<string, typeof edges>();
    for (const e of edges) {
      const arr = m.get(e.source) ?? [];
      arr.push(e);
      m.set(e.source, arr);
    }
    return m;
  }, [edges]);
  const edgesByTarget = useMemo(() => {
    const m = new Map<string, typeof edges>();
    for (const e of edges) {
      const arr = m.get(e.target) ?? [];
      arr.push(e);
      m.set(e.target, arr);
    }
    return m;
  }, [edges]);

  const selectedNode = selectedId ? nodesById.get(selectedId) ?? null : null;
  const drawerNode: DrawerNodeView | null = selectedNode
    ? {
        id: selectedNode.id,
        type: (selectedNode.type ?? 'serial') as SopNodeType,
        label: selectedNode.data.label,
        assignedAgentIds: selectedNode.data.assignedAgentIds ?? [],
        timeoutSeconds: selectedNode.data.timeoutSeconds,
        inputSchema: selectedNode.data.inputSchema,
        outputSchema: selectedNode.data.outputSchema,
      }
    : null;

  const drawerIncoming: DrawerEdgeView[] = useMemo(() => {
    if (!selectedId) return [];
    return (edgesByTarget.get(selectedId) ?? []).map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.data?.label,
      counterpartLabel: nodesById.get(e.source)?.data.label ?? e.source,
    }));
  }, [edgesByTarget, nodesById, selectedId]);

  const drawerOutgoing: DrawerEdgeView[] = useMemo(() => {
    if (!selectedId) return [];
    return (edgesBySource.get(selectedId) ?? []).map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.data?.label,
      counterpartLabel: nodesById.get(e.target)?.data.label ?? e.target,
    }));
  }, [edgesBySource, nodesById, selectedId]);

  const failureDetailNode = failureDetailNodeId ? nodesById.get(failureDetailNodeId) ?? null : null;
  const failureRuntime = failureDetailNodeId ? runtime[failureDetailNodeId] ?? null : null;

  const openDrawerForNode = useCallback((nodeId: string) => {
    setSelectedId(nodeId);
    setDrawerOpen(true);
  }, []);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link
            href="/workflows"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ChevronLeft className="size-3.5" strokeWidth={1.75} />
            {t('breadcrumbBack')}
          </Link>
          <div className="h-5 w-px bg-border" />
          <Input
            value={name}
            onChange={(e) => {
              if (name !== e.target.value) {
                const lastPast = historyRef.current.past[historyRef.current.past.length - 1];
                if (!lastPast || lastPast.name === name) {
                  pushHistory({ nodes, edges, name });
                }
              }
              setName(e.target.value);
            }}
            className="h-9 max-w-md font-medium"
            aria-label={t('sopName')}
          />
          <Badge
            variant={sop.status === 'published' ? 'success' : sop.status === 'draft' ? 'warning' : 'secondary'}
            className="capitalize"
          >
            {sop.status === 'published' ? tCommon('active') : sop.status === 'draft' ? tCommon('draft') : tCommon('archived')} · v{sop.version}
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={undo}
            disabled={!canUndo}
            aria-label={tCommon('undo')}
            title={`${tCommon('undo')} (Ctrl+Z)`}
          >
            <Undo2 className="size-4" strokeWidth={1.75} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={redo}
            disabled={!canRedo}
            aria-label={tCommon('redo')}
            title={`${tCommon('redo')} (Ctrl+Shift+Z)`}
          >
            <Redo2 className="size-4" strokeWidth={1.75} />
          </Button>
          <div className="mx-1 h-5 w-px bg-border" />
          <Button
            variant={isDirty ? 'default' : 'outline'}
            size="sm"
            onClick={() => void save()}
            disabled={saving || !isDirty}
          >
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? tCommon('saving') : tCommon('save')}
          </Button>
          <Button size="sm" onClick={publish} disabled={publishing}>
            <Send className="size-3.5" strokeWidth={1.75} /> {publishing ? tCommon('publishing') : tCommon('publish')}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Palette only — node config moved to right drawer */}
        <aside className="flex w-64 shrink-0 flex-col overflow-y-auto border-r bg-secondary/40 p-3">
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('paletteTitle')}</h2>
          <div className="space-y-1">
            {ADDABLE_TYPES.map((nt) => {
              const { icon: Icon, tone } = TYPE_ICONS[nt];
              const label = t(TYPE_I18N_KEYS[nt]);
              const desc = t(PALETTE_DESC_KEYS[nt]);
              return (
                <button
                  key={nt}
                  className="group flex w-full flex-col gap-0.5 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors hover:border-border hover:bg-card"
                  onClick={() => addNode(nt)}
                  type="button"
                >
                  <span className="flex items-center gap-2 text-xs font-medium">
                    <Icon className={cn('size-3.5', tone)} strokeWidth={1.75} />
                    {label}
                  </span>
                  <span className="pl-5 text-[11px] text-muted-foreground">{desc}</span>
                </button>
              );
            })}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="group flex w-full flex-col gap-0.5 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors hover:border-border hover:bg-card"
                  type="button"
                >
                  <span className="flex items-center gap-2 text-xs font-medium">
                    <ShieldCheck className="size-3.5 text-primary" strokeWidth={1.75} />
                    {t('nodeGate')}
                    <ChevronDown className="ml-auto size-3 text-muted-foreground" strokeWidth={1.75} />
                  </span>
                  <span className="pl-5 text-[11px] text-muted-foreground">{t('descGate')}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <DropdownMenuLabel>{t('gatePickSubtype')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => addNode('review_gate')}>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">{t('nodeReviewGate')}</span>
                    <span className="text-[11px] text-muted-foreground">{t('descReviewGate')}</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => addNode('approval_gate')}>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">{t('nodeApprovalGate')}</span>
                    <span className="text-[11px] text-muted-foreground">{t('descApprovalGate')}</span>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="mt-6 rounded-md border bg-card/60 p-3 text-[11px] text-muted-foreground">
            <p className="font-medium text-foreground">{t('paletteHint')}</p>
            <p className="mt-1">{t('paletteHintBody')}</p>
          </div>
        </aside>

        {/* Canvas */}
        <div className="min-w-0 flex-1">
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, n) => openDrawerForNode(n.id)}
            onPaneClick={() => {
              setSelectedId(null);
              setDrawerOpen(false);
            }}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            fitView
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ type: 'sop' }}
            // Disable ReactFlow's built-in delete key — our top-level keydown
            // listener routes Delete/Backspace through ConfirmDialog instead.
            deleteKeyCode={null}
          >
            <Background gap={24} color="rgba(176, 174, 165, 0.25)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>

      <SopNodeDetailDrawer
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) setSelectedId(null);
        }}
        node={drawerNode}
        incoming={drawerIncoming}
        outgoing={drawerOutgoing}
        orgAgents={orgAgents}
        onLabelChange={updateSelectedLabel}
        onGateSubtypeChange={changeGateSubtype}
        onAgentToggle={toggleAgentAssignment}
        onTimeoutChange={(v) => updateSelectedField('timeoutSeconds', v)}
        onInputSchemaChange={(v) => updateSelectedField('inputSchema', v)}
        onOutputSchemaChange={(v) => updateSelectedField('outputSchema', v)}
        onDelete={() => setDeleteConfirmOpen(true)}
        onJumpToNode={openDrawerForNode}
        onEdgeLabelChange={onEdgeLabelChange}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={t('deleteNodeTitle')}
        description={t('deleteNodeBody', {
          name: selectedNode?.data.label ?? '',
          count:
            (selectedId ? (edgesBySource.get(selectedId)?.length ?? 0) + (edgesByTarget.get(selectedId)?.length ?? 0) : 0),
        })}
        confirmLabel={tCommon('delete')}
        cancelLabel={tCommon('cancel')}
        destructive
        onConfirm={doDeleteSelected}
      />

      <ConfirmDialog
        open={failureDetailNodeId !== null}
        onOpenChange={(open) => {
          if (!open) setFailureDetailNodeId(null);
        }}
        title={
          failureDetailNode
            ? t('failureDetailTitle', { name: failureDetailNode.data.label })
            : t('failureDetailTitleFallback')
        }
        description={
          failureRuntime?.errorMessage ??
          (failureRuntime?.latestTaskTitle
            ? t('failureNoMessageWithTask', { title: failureRuntime.latestTaskTitle })
            : t('failureNoMessage'))
        }
        confirmLabel={failureRuntime?.latestTaskId ? t('viewTask') : tCommon('confirm')}
        cancelLabel={tCommon('close')}
        onConfirm={() => {
          if (failureRuntime?.latestTaskId) {
            window.location.href = `/my-agent?taskId=${encodeURIComponent(failureRuntime.latestTaskId)}`;
          }
          setFailureDetailNodeId(null);
        }}
      />
    </div>
  );
}
