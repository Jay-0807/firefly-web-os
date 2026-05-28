'use client';

import { memo, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  Handle,
  Position,
  NodeToolbar,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Import, Bot, Plus, Pencil, Trash2, AlertTriangle, X, Eye, Save as SaveIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AgentDetailDrawer } from '@/components/organization/agent-detail-drawer';
import { OrgToolbar, type SaveStatus } from '@/components/organization/org-toolbar';
import { NodeEditDialog } from '@/components/organization/node-edit-dialog';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import {
  SaveSuccessDialog,
  type CreatedCredential,
} from '@/components/organization/save-success-dialog';
import { SkillInitDialog } from '@/components/organization/skill-init-dialog';
import { PromptInitDialog } from '@/components/organization/prompt-init-dialog';
import {
  useOrgDraftStore,
  selectIsDirty,
  selectDirtyCount,
  type DraftEmp,
  type DraftDept,
  type SaveResult,
} from '@/lib/store-org-draft';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type Project = { id: string; name: string; status: 'planning' | 'active' | 'done' | 'archived' };

type OrgNodeData = {
  draftEmp: DraftEmp;
  agentId: string | null;
  agentName: string | null;
  agentStatus: 'draft' | 'active' | 'paused' | 'archived' | null;
  isDirtyRow: boolean;
  /**
   * Staggered mesh-in animation index. 0 = first to appear. We multiply by
   * 40ms inside OrgNode so the node wave radiates outward ~300ms for a
   * 10-node chart. Jobs critique §5.1 (P0 #2).
   */
  animationIndex: number;
  /**
   * 轮次 3: true while this node's drawer is open. Forces toolbar to stay
   * visible (hover-then-click pin) and adds a ring to the node itself.
   */
  pinned: boolean;
  onActivate: (agentId: string) => void;
  onOpenDrawer: (emp: DraftEmp, agentId: string | null) => void;
  onAddChild: (emp: DraftEmp) => void;
  onEdit: (emp: DraftEmp) => void;
  onDelete: (emp: DraftEmp) => void;
};

type ServerTreeNode = {
  id: string;
  employee: { id: string; name: string; title: string | null; role: string; email?: string };
  agent: null | { id: string; name: string; status: 'draft' | 'active' | 'paused' | 'archived'; model: string };
  departmentId: string | null;
  projectRole?: string | null;
};

type TreeResponse = {
  view: 'department' | 'project';
  departments: Array<{ id: string; name: string; parentId: string | null }>;
  projects: Project[];
  activeProjectId?: string | null;
  nodes: ServerTreeNode[];
};

const NODE_WIDTH = 220;
const NODE_HEIGHT = 104;

function layoutWithDagre(nodes: Node[], edges: Edge[]): Node[] {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 60 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_WIDTH, height: NODE_HEIGHT }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return nodes.map((n) => {
    const pos = g.node(n.id);
    return { ...n, position: { x: pos.x - NODE_WIDTH / 2, y: pos.y - NODE_HEIGHT / 2 } };
  });
}

// ---------------------------------------------------------------------------
// Custom node — wraps avatar/status + a hover NodeToolbar with CRUD actions.
// ---------------------------------------------------------------------------

function OrgNode({ data, id }: NodeProps<Node<OrgNodeData>>) {
  const t = useTranslations('organization');
  const tCommon = useTranslations('common');
  const status = data.agentStatus ?? 'draft';
  const emp = data.draftEmp;
  // 轮次 3 P0 fix: NodeToolbar is rendered into a React Flow viewport portal,
  // NOT into the OrgNode DOM subtree. So when the user moves the mouse from
  // the node card across the 6px offset gap toward the toolbar, the node's
  // onMouseLeave necessarily fires *before* mouseEnter on the toolbar — and
  // hover flips off, the toolbar disappears, and the user can never click
  // any CRUD action.
  //
  // Fix: a shared hover state with a small "leave grace period". Node leave
  // schedules `setHovered(false)` after 100ms; the toolbar's own onMouseEnter
  // cancels that timeout (keeping the toolbar alive); the toolbar's
  // onMouseLeave clears immediately. This is the MUI Tooltip "interactive"
  // pattern. Additionally, clicking the node opens the drawer AND pins the
  // toolbar via parent state (data.pinned), so the toolbar remains visible
  // while the user is reading the drawer.
  const [hovered, setHovered] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHide = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };
  const scheduleHide = () => {
    cancelHide();
    hideTimerRef.current = setTimeout(() => setHovered(false), 100);
  };

  // Cleanup on unmount.
  useEffect(() => () => cancelHide(), []);

  // Jobs critique §1 + §5.1 (P0 #2): mesh-in animation runs on the node's
  // first mount only. The ref prevents re-triggering when React Flow
  // re-renders during pan/zoom or CRUD. Each node waits animationIndex * 40ms
  // so the wave radiates out from the first-laid-out nodes.
  const firstMountRef = useRef(true);
  useEffect(() => {
    firstMountRef.current = false;
  }, []);
  const animationClass = firstMountRef.current ? 'animate-mesh-in' : '';
  const animationDelay = firstMountRef.current
    ? `${Math.min(data.animationIndex, 30) * 40}ms`
    : undefined;

  const toolbarVisible = hovered || data.pinned;

  return (
    <>
      <NodeToolbar
        isVisible={toolbarVisible}
        position={Position.Top}
        offset={6}
      >
        {/*
         * Wrapping in a div so we can attach mouse handlers to the same
         * surface that React Flow uses for layout — NodeToolbar accepts
         * className but the real hover surface is its child container.
         */}
        <div
          className="flex gap-1 rounded-md border bg-card p-1 shadow-md"
          onMouseEnter={() => {
            cancelHide();
            setHovered(true);
          }}
          onMouseLeave={() => {
            cancelHide();
            setHovered(false);
          }}
        >
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('nodeAdd')}
          title={t('nodeAdd')}
          onClick={(e) => {
            e.stopPropagation();
            data.onAddChild(emp);
          }}
        >
          <Plus className="size-3" strokeWidth={1.75} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('nodeEdit')}
          title={t('nodeEdit')}
          onClick={(e) => {
            e.stopPropagation();
            data.onEdit(emp);
          }}
        >
          <Pencil className="size-3" strokeWidth={1.75} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-destructive"
          aria-label={t('nodeDelete')}
          title={t('nodeDelete')}
          onClick={(e) => {
            e.stopPropagation();
            data.onDelete(emp);
          }}
        >
          <Trash2 className="size-3" strokeWidth={1.75} />
        </Button>
        </div>
      </NodeToolbar>

      <div
        className={cn(
          'group relative w-[220px] cursor-pointer rounded-lg border bg-card shadow-xs transition-colors hover:border-primary/50 hover:bg-card/80',
          data.isDirtyRow ? 'border-[color:var(--color-accent-amber)]' : '',
          // Pinned (drawer-open) gets a soft ring so the user knows which
          // node is "selected" and explains why the toolbar is sticking.
          data.pinned ? 'ring-2 ring-primary/40' : '',
          animationClass
        )}
        style={animationDelay ? { animationDelay } : undefined}
        onClick={() => data.onOpenDrawer(emp, data.agentId)}
        onMouseEnter={() => {
          cancelHide();
          setHovered(true);
        }}
        onMouseLeave={scheduleHide}
        data-employee-id={id}
      >
        {/* P1 fix (Jobs critique §3.5): amber dot on dirty nodes so the scan
            reading of "which rows changed" is unambiguous on 50+ node charts. */}
        {data.isDirtyRow ? (
          <span
            className="absolute -left-1 -top-1 size-2.5 rounded-full bg-[color:var(--color-accent-amber)] ring-2 ring-card"
            aria-label={t('rowDirty')}
          />
        ) : null}
        <Handle type="target" position={Position.Top} className="!h-2 !w-2 !bg-primary" />
        <div className="flex items-center gap-2.5 border-b px-3 py-2">
          <AgentAvatar employeeName={emp.name} agentStatus={status} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium leading-tight">{emp.name}</div>
            <div className="truncate text-xs text-muted-foreground">{emp.title ?? tCommon('empty')}</div>
            {emp.projectRole ? (
              <div className="truncate text-xs text-primary">{emp.projectRole}</div>
            ) : null}
          </div>
          {data.isDirtyRow ? (
            <Badge variant="warning" className="px-1 py-0 text-[10px]">
              {t('rowDirty')}
            </Badge>
          ) : null}
        </div>
        <div className="px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Bot className="size-3 text-primary" strokeWidth={1.75} />
              <span className="truncate">{data.agentName ?? t('noAgent')}</span>
            </div>
            <Badge
              variant={status === 'active' ? 'success' : status === 'draft' ? 'warning' : 'secondary'}
              className="capitalize"
            >
              {tCommon(status)}
            </Badge>
          </div>
          {/*
           * Per-node "Activate agent" button removed — agents are now active
           * by default after org save. The status badge above still shows
           * paused/archived if an admin has set those.
           */}
        </div>
        <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !bg-primary" />
      </div>
    </>
  );
}

// Step D batch-2 P2: memo so the 1054-line OrgChartInner's frequent
// re-renders don't propagate to every employee node.
const MemoOrgNode = memo(OrgNode);
const nodeTypes = { orgNode: MemoOrgNode };

// ---------------------------------------------------------------------------
// Inner component
// ---------------------------------------------------------------------------

function OrgChartInner() {
  const t = useTranslations('organization');
  const tErr = useTranslations('errors');
  const router = useRouter();

  // store
  const departments = useOrgDraftStore((s) => s.departments);
  const employees = useOrgDraftStore((s) => s.employees);
  const passwords = useOrgDraftStore((s) => s.passwords);
  const sessionPasswords = useOrgDraftStore((s) => s.sessionPasswords);
  const savedPasswords = useOrgDraftStore((s) => s.savedPasswords);
  const accountStatus = useOrgDraftStore((s) => s.accountStatus);
  const hydrated = useOrgDraftStore((s) => s.hydrated);
  const isDirty = useOrgDraftStore(selectIsDirty);
  const dirtyCount = useOrgDraftStore(selectDirtyCount);
  const mergeServerTree = useOrgDraftStore((s) => s.mergeServerTree);
  const upsertEmployee = useOrgDraftStore((s) => s.upsertEmployee);
  const removeEmployee = useOrgDraftStore((s) => s.removeEmployee);
  const markSaved = useOrgDraftStore((s) => s.markSaved);
  const setSavedPassword = useOrgDraftStore((s) => s.setSavedPassword);
  const savedSnapshot = useOrgDraftStore((s) => s.savedSnapshot);

  // local UI state
  const [tree, setTree] = useState<TreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'department' | 'project'>('department');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerEmp, setDrawerEmp] = useState<DraftEmp | null>(null);
  const [drawerAgentId, setDrawerAgentId] = useState<string | null>(null);
  // 轮次 3: id of the node whose drawer is currently open. Drives the toolbar
  // pin and the node ring. Cleared when drawer closes (or another node's
  // drawer opens, which overwrites this).
  const [pinnedNodeId, setPinnedNodeId] = useState<string | null>(null);
  const [editDialog, setEditDialog] = useState<
    { mode: 'add' | 'edit'; initial: DraftEmp | null; parentDeptId: string | null } | null
  >(null);
  const [confirmDelete, setConfirmDelete] = useState<DraftEmp | null>(null);
  const [confirmReimport, setConfirmReimport] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [partialErrors, setPartialErrors] = useState<SaveResult[]>([]);
  const saveLockRef = useRef(false);
  // Jobs critique §3.6 + §5.3 (P1 #8): post-save ceremony state.
  // `flashKey` forces the green flash element to remount every success so
  // the animation replays even if the user saves twice in a row.
  const [flashKey, setFlashKey] = useState(0);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [successCredentials, setSuccessCredentials] = useState<CreatedCredential[]>([]);
  // 2026-04-25: SkillInitDialog open state (W1 completion). The dialog itself
  // fetches /api/agents/match-skills on mount; we just toggle visibility.
  const [skillInitOpen, setSkillInitOpen] = useState(false);
  // 2026-04-25: PromptInitDialog open state (companion to skill init). The
  // dialog fetches /api/agents/match-prompts on mount.
  const [promptInitOpen, setPromptInitOpen] = useState(false);

  // Load server tree
  const load = useCallback(
    async (opts?: { view?: 'department' | 'project'; projectId?: string | null }) => {
      const v = opts?.view ?? view;
      const pid = opts?.projectId ?? activeProjectId;
      const query = new URLSearchParams({ view: v });
      if (v === 'project' && pid) query.set('projectId', pid);
      let data: TreeResponse;
      try {
        data = await api.get<TreeResponse>(`/api/org/tree?${query.toString()}`);
      } catch {
        setLoading(false);
        return;
      }
      setTree(data);
      if (v === 'project' && !pid) {
        setActiveProjectId(data.activeProjectId ?? null);
      }
      mergeServerTree({
        departments: data.departments.map((d) => ({
          id: d.id,
          name: d.name,
          parentId: d.parentId,
        })),
        employees: data.nodes.map((n) => ({
          id: n.employee.id,
          name: n.employee.name,
          email: n.employee.email ?? '',
          title: n.employee.title,
          role: (['owner', 'admin', 'manager', 'employee'].includes(n.employee.role)
            ? n.employee.role
            : 'employee') as DraftEmp['role'],
          accountMode: 'create',
          departmentId: n.departmentId,
          projectRole: n.projectRole ?? null,
          serverEmployeeId: n.employee.id,
        })),
      });
      setLoading(false);
    },
    [view, activeProjectId, mergeServerTree]
  );

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Contract C7: beforeunload guard
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Server-side agent lookup by employee id
  const agentByEmp = useMemo(() => {
    const m = new Map<string, { id: string; name: string; status: 'draft' | 'active' | 'paused' | 'archived' }>();
    if (tree) {
      for (const n of tree.nodes) {
        if (n.agent) m.set(n.employee.id, n.agent);
      }
    }
    return m;
  }, [tree]);

  // Node action handlers
  const openDrawer = useCallback((emp: DraftEmp, agentId: string | null) => {
    setDrawerEmp(emp);
    setDrawerAgentId(agentId);
    setDrawerOpen(true);
    setPinnedNodeId(emp.id);
  }, []);

  const handleDrawerOpenChange = useCallback((v: boolean) => {
    setDrawerOpen(v);
    if (!v) setPinnedNodeId(null);
  }, []);

  const handleAddChild = useCallback((parent: DraftEmp) => {
    setEditDialog({ mode: 'add', initial: null, parentDeptId: parent.departmentId });
  }, []);

  const handleEdit = useCallback((emp: DraftEmp) => {
    setEditDialog({ mode: 'edit', initial: emp, parentDeptId: emp.departmentId });
  }, []);

  const handleDelete = useCallback((emp: DraftEmp) => {
    setConfirmDelete(emp);
  }, []);

  const activateAgent = useCallback(
    async (agentId: string) => {
      try {
        await api.post(`/api/agents/${agentId}/activate`);
      } catch (e) {
        toast.error(t('saveFailed'), { description: tErr(humanizeError(e)) });
      }
      await load();
      setDrawerOpen(false);
    },
    [load, t, tErr]
  );

  // Compute baseline for dirty-row highlighting
  const savedEmpById = useMemo(() => {
    const m = new Map<string, DraftEmp>();
    if (savedSnapshot) {
      for (const e of savedSnapshot.employees) m.set(e.id, e);
    }
    return m;
  }, [savedSnapshot]);

  // React Flow nodes/edges
  const { nodes, edges } = useMemo(() => {
    if (employees.length === 0) return { nodes: [], edges: [] };

    const baseNodes: Node[] = employees.map((emp, idx) => {
      const agentMeta = agentByEmp.get(emp.id);
      const baseline = savedEmpById.get(emp.id);
      const dirtyRow = !baseline || JSON.stringify(baseline) !== JSON.stringify(emp);
      return {
        id: emp.id,
        type: 'orgNode',
        position: { x: 0, y: 0 },
        data: {
          draftEmp: emp,
          agentId: agentMeta?.id ?? null,
          agentName: agentMeta?.name ?? null,
          agentStatus: agentMeta?.status ?? null,
          isDirtyRow: dirtyRow,
          animationIndex: idx,
          pinned: pinnedNodeId === emp.id,
          onActivate: activateAgent,
          onOpenDrawer: openDrawer,
          onAddChild: handleAddChild,
          onEdit: handleEdit,
          onDelete: handleDelete,
        } satisfies OrgNodeData,
      };
    });

    const byDept = new Map<string, DraftEmp[]>();
    for (const e of employees) {
      const k = e.departmentId ?? '__root__';
      if (!byDept.has(k)) byDept.set(k, []);
      byDept.get(k)!.push(e);
    }

    const baseEdges: Edge[] = [];
    const headByDept = new Map<string, string>();
    for (const [deptId, members] of byDept) {
      const head =
        members.find((m) => m.role === 'owner') ??
        members.find((m) => m.role === 'admin') ??
        members.find((m) => m.role === 'manager') ??
        members[0];
      if (head) headByDept.set(deptId, head.id);
      for (const m of members) {
        if (head && m.id !== head.id) {
          baseEdges.push({ id: `e-${head.id}-${m.id}`, source: head.id, target: m.id });
        }
      }
    }
    for (const d of departments) {
      if (!d.parentId) continue;
      const parentHead = headByDept.get(d.parentId);
      const ownHead = headByDept.get(d.id);
      if (parentHead && ownHead && parentHead !== ownHead) {
        baseEdges.push({ id: `de-${parentHead}-${ownHead}`, source: parentHead, target: ownHead });
      }
    }
    const owner = employees.find((e) => e.role === 'owner');
    if (owner) {
      // First-pass: connect owner to the head of every top-level department.
      for (const d of departments) {
        if (d.parentId) continue;
        const head = headByDept.get(d.id);
        if (head && head !== owner.id) {
          baseEdges.push({ id: `oe-${owner.id}-${head}`, source: owner.id, target: head });
        }
      }
      // Orphan fallback: if a top-level dept has no member (a "virtual root"
      // dept inserted by the LLM as a parent container, e.g. "总部" wrapping
      // 5 real departments), the first-pass leaves the real department heads
      // disconnected from the owner because their parentId points at the
      // empty wrapper. Sweep one more time: any non-owner employee that
      // isn't already the target of some edge gets a direct line from the
      // owner so the chart never renders as floating islands.
      const targets = new Set(baseEdges.map((e) => e.target));
      for (const e of employees) {
        if (e.id === owner.id) continue;
        if (targets.has(e.id)) continue;
        baseEdges.push({ id: `oo-${owner.id}-${e.id}`, source: owner.id, target: e.id });
      }
    }

    return { nodes: layoutWithDagre(baseNodes, baseEdges), edges: baseEdges };
  }, [
    employees,
    departments,
    agentByEmp,
    savedEmpById,
    pinnedNodeId,
    activateAgent,
    openDrawer,
    handleAddChild,
    handleEdit,
    handleDelete,
  ]);

  // Save handler — contract C3 + C6
  const handleSave = useCallback(async () => {
    if (saveLockRef.current) return; // hard double-click guard
    if (!isDirty) return;
    saveLockRef.current = true;
    setSaveStatus('saving');
    setSaveError(null);
    setPartialErrors([]);

    const body = {
      departments: departments.map((d) => ({
        id: d.id,
        name: d.name,
        parentId: d.parentId,
        description: d.description ?? null,
      })),
      employees: employees.map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        title: e.title,
        role: e.role,
        departmentId: e.departmentId,
        accountMode: e.accountMode,
        password: e.accountMode === 'create' ? passwords[e.id] : undefined,
        projectRole: e.projectRole ?? null,
      })),
    };

    try {
      const data = await api.post<{
        ok: true;
        partialFailure: boolean;
        results: SaveResult[];
        tree: {
          departments: DraftDept[];
          employees: Array<{
            id: string;
            name: string;
            email: string;
            title: string | null;
            role: string;
            departmentId: string | null;
          }>;
        };
      }>('/api/org/save', body);

      const newSnapshot = {
        departments: data.tree.departments.map((d) => ({
          id: d.id,
          name: d.name,
          parentId: d.parentId,
          description: null,
        })),
        employees: data.tree.employees.map((e) => ({
          id: e.id,
          name: e.name,
          email: e.email,
          title: e.title,
          role: (['owner', 'admin', 'manager', 'employee'].includes(e.role)
            ? e.role
            : 'employee') as DraftEmp['role'],
          accountMode: 'create' as const,
          departmentId: e.departmentId,
          projectRole: null,
          serverEmployeeId: e.id,
        })),
      };

      // Collect the now-registered credentials BEFORE markSaved() clears
      // `passwords` (markSaved moves them into sessionPasswords keyed by
      // serverEmployeeId; we want them keyed by human name+email for the
      // success dialog).
      const priorPasswords = { ...passwords };
      const createdCreds: CreatedCredential[] = data.results
        .filter((r) => r.status === 'created')
        .map((r) => {
          const emp = employees.find((e) => e.id === r.employeeId);
          const pwd = priorPasswords[r.employeeId];
          if (!emp || !pwd) return null;
          return { employeeName: emp.name, email: emp.email, password: pwd };
        })
        .filter((x): x is CreatedCredential => x !== null);

      markSaved(data.results, newSnapshot);
      setSaveStatus(data.partialFailure ? 'error' : 'success');
      if (data.partialFailure) {
        setPartialErrors(data.results.filter((r) => r.status === 'error'));
        toast.warning(t('savePartialFailure'), {
          description: `${data.results.filter((r) => r.status === 'error').length} rows failed`,
        });
      } else {
        toast.success(t('saveSuccess'));
        // Fire the green flash by remounting the flash element.
        setFlashKey((k) => k + 1);
        // Only open the credentials ceremony if we actually created accounts
        // this round. An all-"bound" or all-"no_login" save doesn't need it.
        if (createdCreds.length > 0) {
          setSuccessCredentials(createdCreds);
          setSuccessDialogOpen(true);
        }
      }
      await load();
    } catch (e) {
      const msg = tErr(humanizeError(e));
      setSaveError(msg);
      setSaveStatus('error');
      toast.error(t('saveFailed'), { description: msg });
    } finally {
      saveLockRef.current = false;
    }
  }, [isDirty, departments, employees, passwords, markSaved, load, t, tErr]);

  const handleEditSubmit = useCallback(
    (emp: DraftEmp) => {
      upsertEmployee(emp);
    },
    [upsertEmployee]
  );

  const handleDeleteConfirmed = useCallback(() => {
    if (confirmDelete) {
      removeEmployee(confirmDelete.id);
    }
    setConfirmDelete(null);
  }, [confirmDelete, removeEmployee]);

  // Render gates
  if (loading && !hydrated) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Skeleton className="h-full w-full" />
      </div>
    );
  }

  const projectsList = tree?.projects ?? [];
  const isEmpty = employees.length === 0 && (tree?.nodes.length ?? 0) === 0;

  if (isEmpty) {
    // Jobs critique §3.7 (P1 #9): four-frame journey illustration so the
    // first-time visitor understands the full arc before clicking "Import".
    const emptySteps: Array<{
      icon: typeof Import;
      titleKey:
        | 'emptyStep1Title'
        | 'emptyStep2Title'
        | 'emptyStep3Title'
        | 'emptyStep4Title';
      bodyKey: 'emptyStep1Body' | 'emptyStep2Body' | 'emptyStep3Body' | 'emptyStep4Body';
    }> = [
      { icon: Import, titleKey: 'emptyStep1Title', bodyKey: 'emptyStep1Body' },
      { icon: Eye, titleKey: 'emptyStep2Title', bodyKey: 'emptyStep2Body' },
      { icon: SaveIcon, titleKey: 'emptyStep3Title', bodyKey: 'emptyStep3Body' },
      { icon: Bot, titleKey: 'emptyStep4Title', bodyKey: 'emptyStep4Body' },
    ];
    return (
      <div className="flex h-full flex-col">
        <OrgToolbar
          view={view}
          onViewChange={(v) => {
            setView(v);
            void load({ view: v, projectId: activeProjectId });
          }}
          projects={projectsList}
          activeProjectId={activeProjectId}
          onProjectChange={(pid) => {
            setActiveProjectId(pid);
            void load({ view: 'project', projectId: pid });
          }}
          isDirty={isDirty}
          dirtyCount={dirtyCount}
          saveStatus={saveStatus}
          onSave={handleSave}
          onReimport={() => router.push('/organization/import')}
          hasSavedEmployees={false}
          onAutoAssignSkills={() => setSkillInitOpen(true)}
          onAutoInitPrompts={() => setPromptInitOpen(true)}
        />
        <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
          <div className="max-w-2xl text-center">
            <h2 className="font-serif text-2xl tracking-tight">{t('emptyTitle')}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{t('emptySubtitle')}</p>
          </div>
          <div className="grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {emptySteps.map((step, i) => {
              const Icon = step.icon;
              return (
                <Card key={step.titleKey} className="border-dashed">
                  <CardContent className="flex flex-col gap-2 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                        {i + 1}
                      </span>
                      <Icon className="size-4 text-primary" strokeWidth={1.75} />
                    </div>
                    <div className="text-sm font-medium leading-tight">
                      {t(step.titleKey)}
                    </div>
                    <div className="text-xs leading-relaxed text-muted-foreground">
                      {t(step.bodyKey)}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Button asChild>
            <Link href="/organization/import">
              <Import className="size-4" strokeWidth={1.75} /> {t('importButton')}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // Drawer credentials — read order (轮次 3):
  //   1. draft password (clientId-keyed, in-memory + persisted via zustand)
  //   2. savedPasswords (email-keyed, persisted) — survives refresh + tab swap
  //   3. sessionPasswords (legacy serverEmployeeId-keyed, in-memory only)
  // If all three miss, the drawer renders the Reset CTA instead of cleartext.
  const drawerEmpClientId = drawerEmp?.id ?? '';
  const drawerServerId = drawerEmp?.serverEmployeeId ?? null;
  const drawerEmail = drawerEmp?.email?.toLowerCase() ?? null;
  const passwordPreview =
    drawerEmp?.accountMode === 'create'
      ? passwords[drawerEmpClientId] ??
        (drawerEmail ? savedPasswords[drawerEmail] : undefined) ??
        (drawerServerId ? sessionPasswords[drawerServerId] : undefined)
      : undefined;
  const drawerAccountStatusValue = drawerEmp ? accountStatus[drawerEmp.id] : undefined;
  // 轮次 3: "savedThisSession" loses meaning once we persist; replace with
  // "have we ever saved a credential for this employee?" check.
  const drawerHasStoredPassword = Boolean(passwordPreview);
  const drawerInDraft = drawerEmp ? !drawerEmp.serverEmployeeId : false;

  return (
    <div className="flex h-full flex-col">
      <OrgToolbar
        view={view}
        onViewChange={(v) => {
          setView(v);
          void load({ view: v, projectId: activeProjectId });
        }}
        projects={projectsList}
        activeProjectId={activeProjectId}
        onProjectChange={(pid) => {
          setActiveProjectId(pid);
          void load({ view: 'project', projectId: pid });
        }}
        isDirty={isDirty}
        dirtyCount={dirtyCount}
        saveStatus={saveStatus}
        onSave={handleSave}
        onReimport={() => {
          if (isDirty) setConfirmReimport(true);
          else router.push('/organization/import');
        }}
        hasSavedEmployees={(tree?.nodes.length ?? 0) > 0}
        onAutoAssignSkills={() => setSkillInitOpen(true)}
        onAutoInitPrompts={() => setPromptInitOpen(true)}
      />

      {/*
       * Jobs critique §3.6 (P1 #8): 3px green flash beneath the toolbar on
       * successful save. Remounts on every success via flashKey so the
       * animation replays back-to-back saves.
       */}
      {flashKey > 0 ? (
        <div
          key={flashKey}
          aria-hidden
          className="animate-save-flash h-[3px] w-full bg-[color:var(--color-accent-green)]"
        />
      ) : null}

      {/*
       * P1 fix (Jobs critique §3.3): removed the full-width UnsavedBanner.
       * The dirty state is already communicated by (a) the emphasis-color
       * Save button + unsaved count badge in the toolbar, and (b) the amber
       * dot + border on individual dirty nodes. A third banner was overkill.
       * We keep only the destructive banner for save errors below.
       */}

      {/* Save error / partial failure banner */}
      {saveStatus === 'error' && (saveError || partialErrors.length > 0) ? (
        <div className="flex items-start gap-2 border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" strokeWidth={1.75} />
          <div className="flex-1">
            <div className="font-medium">
              {partialErrors.length > 0 ? t('savePartialFailure') : t('saveFailed')}
            </div>
            {saveError ? <div className="text-muted-foreground">{saveError}</div> : null}
            {partialErrors.length > 0 ? (
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {partialErrors.map((p) => {
                  const emp = employees.find((e) => e.id === p.employeeId);
                  return (
                    <li key={p.employeeId}>
                      {emp?.name ?? p.employeeId}: {p.error?.message ?? 'unknown'}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
          <button
            onClick={() => {
              setSaveStatus('idle');
              setSaveError(null);
              setPartialErrors([]);
            }}
            aria-label={t('dismiss')}
            className="rounded-sm p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" strokeWidth={1.75} />
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          attributionPosition="bottom-right"
          proOptions={{ hideAttribution: true }}
          onNodeContextMenu={(event, node) => {
            event.preventDefault();
            const emp = (node.data as OrgNodeData).draftEmp;
            handleEdit(emp);
          }}
          defaultEdgeOptions={{
            type: 'smoothstep',
            style: { strokeWidth: 1.5, stroke: 'var(--color-firefly-gray-mid)' },
          }}
        >
          <Background gap={24} color="rgba(176, 174, 165, 0.25)" />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeStrokeWidth={1.5} nodeColor={() => 'rgba(217, 119, 87, 0.3)'} />
        </ReactFlow>
      </div>

      <AgentDetailDrawer
        agentId={drawerAgentId}
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        onActivate={activateAgent}
        accountInfo={
          drawerEmp
            ? {
                email: drawerEmp.email,
                accountMode: drawerEmp.accountMode,
                passwordPreview,
                accountStatus: drawerAccountStatusValue,
                isDraft: drawerInDraft,
                hasStoredPassword: drawerHasStoredPassword,
                serverEmployeeId: drawerEmp.serverEmployeeId ?? null,
                onResetPassword:
                  drawerEmp.serverEmployeeId
                    ? async () => {
                        const empId = drawerEmp.serverEmployeeId!;
                        try {
                          const data = await api.post<{ password: string }>(
                            `/api/employees/${empId}/reset-password`,
                          );
                          const pw = data.password;
                          setSavedPassword(drawerEmp.email, pw);
                          toast.success(t('passwordResetSuccess'));
                          return pw;
                        } catch (e) {
                          toast.error(t('passwordResetFailed'), {
                            description: tErr(humanizeError(e)),
                          });
                          return null;
                        }
                      }
                    : null,
              }
            : undefined
        }
      />

      {editDialog ? (
        <NodeEditDialog
          open={Boolean(editDialog)}
          onOpenChange={(v) => {
            if (!v) setEditDialog(null);
          }}
          mode={editDialog.mode}
          initial={editDialog.initial}
          parentDeptId={editDialog.parentDeptId}
          departments={departments}
          emailDomain="company.local"
          onSubmit={(emp) => {
            handleEditSubmit(emp);
            setEditDialog(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(v) => {
          if (!v) setConfirmDelete(null);
        }}
        title={t('nodeDeleteConfirmTitle')}
        description={
          confirmDelete
            ? t('nodeDeleteConfirmDesc', {
                name: confirmDelete.name,
                count: 0,
              })
            : ''
        }
        confirmLabel={t('nodeDelete')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={handleDeleteConfirmed}
      />

      <ConfirmDialog
        open={confirmReimport}
        onOpenChange={setConfirmReimport}
        title={t('reimportConfirmTitle')}
        description={t('reimportConfirmDesc')}
        confirmLabel={t('toolbarReimport')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={() => {
          router.push('/organization/import');
        }}
      />

      {/* Jobs critique §3.6 + §5.3 (P1 #8): post-save credentials ceremony. */}
      <SaveSuccessDialog
        open={successDialogOpen}
        onOpenChange={setSuccessDialogOpen}
        credentials={successCredentials}
      />

      {/* 2026-04-25 W1 completion: HITL skill auto-assignment. */}
      <SkillInitDialog
        open={skillInitOpen}
        onOpenChange={setSkillInitOpen}
        onApplied={() => {
          // Refetch tree so drawer skill counts (and any badges) reflect new bindings.
          void load();
        }}
      />

      {/* 2026-04-25 prompt-init companion: HITL system prompt initialization. */}
      <PromptInitDialog
        open={promptInitOpen}
        onOpenChange={setPromptInitOpen}
        onApplied={() => {
          // Refetch tree so drawer system-prompt section reflects the update.
          void load();
        }}
      />
    </div>
  );
}

export function OrgChart() {
  return (
    <ReactFlowProvider>
      <OrgChartInner />
    </ReactFlowProvider>
  );
}
