'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { generateDraftPassword } from '@/lib/utils/draft-password';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One department in the draft. `id` is a client-stable id (uuid-ish or d-*). */
export type DraftDept = {
  id: string;
  name: string;
  parentId: string | null;
  description?: string | null;
};

export type DraftEmp = {
  id: string; // client-stable id
  name: string;
  email: string;
  title: string | null;
  departmentId: string | null;
  role: 'owner' | 'admin' | 'manager' | 'employee';
  accountMode: 'create' | 'bind' | 'none';
  /** Stable position in org chart (optional; used by React Flow layout cache). */
  projectRole?: string | null;
  /** Server-side employeeId once saved (mapping to DB). */
  serverEmployeeId?: string | null;
};

export type AccountSaveStatus = 'created' | 'bound' | 'no_login' | 'error';

export type SaveResult = {
  employeeId: string; // client id
  status: AccountSaveStatus;
  userId?: string;
  serverEmployeeId?: string;
  error?: { code: string; message: string };
};

export type DraftSnapshot = {
  departments: DraftDept[];
  employees: DraftEmp[];
};

type OrgDraftState = {
  departments: DraftDept[];
  employees: DraftEmp[];
  /** clientId → plaintext initial password (persisted, so refresh keeps it) */
  passwords: Record<string, string>;
  /**
   * Snapshot of last-saved state. Used to compute isDirty(). Null means
   * "never saved in this browser" — any draft content is dirty.
   */
  savedSnapshot: DraftSnapshot | null;
  /**
   * Post-save, one-session mapping serverEmployeeId → plaintext password so
   * the drawer can still render the password until the tab closes. NOT persisted.
   * (kept for backward compat; new code reads `savedPasswords` keyed by email)
   */
  sessionPasswords: Record<string, string>;
  /**
   * Post-save mapping email (lowercase) → plaintext password.
   *
   * Memory-only — explicitly excluded from persist; cleared on tab close.
   * (Step D batch-2 S2: was previously persisted to localStorage but that
   * leaked plaintext passwords to disk. Admins now must use the Reset CTA
   * fallback to recover passwords after a refresh.)
   */
  savedPasswords: Record<string, string>;
  /** Server account status by clientId, populated after save. */
  accountStatus: Record<string, AccountSaveStatus>;
  /** True once draft has been hydrated from localStorage (SSR-safe gating). */
  hydrated: boolean;
};

type OrgDraftActions = {
  setDraft: (input: { departments: DraftDept[]; employees: DraftEmp[]; passwords?: Record<string, string> }) => void;
  mergeServerTree: (snapshot: DraftSnapshot) => void;
  upsertDept: (dept: DraftDept) => void;
  removeDept: (id: string, cascade?: boolean) => void;
  upsertEmployee: (emp: DraftEmp) => void;
  removeEmployee: (id: string) => void;
  ensurePassword: (clientId: string) => string;
  clearDraft: () => void;
  markSaved: (results: SaveResult[], snapshot: DraftSnapshot) => void;
  setHydrated: (v: boolean) => void;
  /** 轮次 3: write a password into the persisted email-keyed map. Used after
   *  reset-password admin flow. Email is normalized to lowercase. */
  setSavedPassword: (email: string, password: string) => void;
  /** 轮次 3: forget all persisted plaintext passwords (drawer "clear" action). */
  clearSavedPasswords: () => void;
};

type OrgDraftStore = OrgDraftState & OrgDraftActions;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalize(snap: DraftSnapshot): DraftSnapshot {
  return {
    departments: [...snap.departments]
      .map((d) => ({ id: d.id, name: d.name, parentId: d.parentId, description: d.description ?? null }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    employees: [...snap.employees]
      .map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email.toLowerCase(),
        title: e.title ?? null,
        departmentId: e.departmentId,
        role: e.role,
        accountMode: e.accountMode,
        projectRole: e.projectRole ?? null,
      } as DraftEmp))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function deepEqualSnapshot(a: DraftSnapshot, b: DraftSnapshot): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useOrgDraftStore = create<OrgDraftStore>()(
  persist(
    (set, get) => ({
      departments: [],
      employees: [],
      passwords: {},
      savedSnapshot: null,
      sessionPasswords: {},
      savedPasswords: {},
      accountStatus: {},
      hydrated: false,

      setHydrated: (v) => set({ hydrated: v }),

      setDraft: ({ departments, employees, passwords }) => {
        const nextPasswords: Record<string, string> = { ...(passwords ?? {}) };
        for (const e of employees) {
          if (e.accountMode === 'create' && !nextPasswords[e.id]) {
            nextPasswords[e.id] = generateDraftPassword();
          }
        }
        set({
          departments,
          employees,
          passwords: nextPasswords,
          // First-time draft has no saved baseline
          savedSnapshot: null,
          accountStatus: {},
        });
      },

      mergeServerTree: (snapshot) => {
        // Only overwrite client state if we have NO existing draft (e.g. first
        // page load after save). Otherwise keep the local draft (it may have
        // unsaved edits that differ from the server).
        const s = get();
        if (s.departments.length === 0 && s.employees.length === 0) {
          set({
            departments: snapshot.departments,
            employees: snapshot.employees,
            savedSnapshot: snapshot,
          });
        } else {
          // Keep draft, but refresh baseline so isDirty is computed correctly.
          set({ savedSnapshot: snapshot });
        }
      },

      upsertDept: (dept) =>
        set((state) => {
          const i = state.departments.findIndex((d) => d.id === dept.id);
          if (i >= 0) {
            const next = [...state.departments];
            next[i] = dept;
            return { departments: next };
          }
          return { departments: [...state.departments, dept] };
        }),

      removeDept: (id, cascade = true) =>
        set((state) => {
          const toRemove = new Set<string>([id]);
          if (cascade) {
            // BFS over descendant departments
            let changed = true;
            while (changed) {
              changed = false;
              for (const d of state.departments) {
                if (d.parentId && toRemove.has(d.parentId) && !toRemove.has(d.id)) {
                  toRemove.add(d.id);
                  changed = true;
                }
              }
            }
          }
          return {
            departments: state.departments.filter((d) => !toRemove.has(d.id)),
            employees: state.employees.map((e) =>
              e.departmentId && toRemove.has(e.departmentId) ? { ...e, departmentId: null } : e
            ),
          };
        }),

      upsertEmployee: (emp) =>
        set((state) => {
          const i = state.employees.findIndex((e) => e.id === emp.id);
          const nextPasswords = { ...state.passwords };
          if (emp.accountMode === 'create' && !nextPasswords[emp.id]) {
            nextPasswords[emp.id] = generateDraftPassword();
          }
          if (emp.accountMode !== 'create' && nextPasswords[emp.id]) {
            delete nextPasswords[emp.id];
          }
          if (i >= 0) {
            const next = [...state.employees];
            next[i] = emp;
            return { employees: next, passwords: nextPasswords };
          }
          return { employees: [...state.employees, emp], passwords: nextPasswords };
        }),

      removeEmployee: (id) =>
        set((state) => {
          const nextPasswords = { ...state.passwords };
          delete nextPasswords[id];
          return {
            employees: state.employees.filter((e) => e.id !== id),
            passwords: nextPasswords,
          };
        }),

      ensurePassword: (clientId) => {
        const existing = get().passwords[clientId];
        if (existing) return existing;
        const pw = generateDraftPassword();
        set((state) => ({ passwords: { ...state.passwords, [clientId]: pw } }));
        return pw;
      },

      clearDraft: () =>
        set({
          departments: [],
          employees: [],
          passwords: {},
          savedSnapshot: null,
          accountStatus: {},
        }),

      markSaved: (results, snapshot) =>
        set((state) => {
          const sessionPasswords: Record<string, string> = { ...state.sessionPasswords };
          const savedPasswords: Record<string, string> = { ...state.savedPasswords };
          const accountStatus: Record<string, AccountSaveStatus> = { ...state.accountStatus };
          // Build clientId → email lookup to persist passwords by email
          // (durable across re-imports / id churn).
          const emailByClientId = new Map<string, string>();
          for (const e of state.employees) emailByClientId.set(e.id, e.email.toLowerCase());

          for (const r of results) {
            accountStatus[r.employeeId] = r.status;
            const pw = state.passwords[r.employeeId];
            if (r.status === 'created' && pw) {
              if (r.serverEmployeeId) sessionPasswords[r.serverEmployeeId] = pw;
              const email = emailByClientId.get(r.employeeId);
              if (email) savedPasswords[email] = pw;
            }
          }
          return {
            savedSnapshot: snapshot,
            sessionPasswords,
            savedPasswords,
            accountStatus,
            // Overwrite local draft with server snapshot so future edits are
            // diffed against the authoritative state.
            departments: snapshot.departments,
            employees: snapshot.employees,
          };
        }),

      setSavedPassword: (email, password) =>
        set((state) => ({
          savedPasswords: { ...state.savedPasswords, [email.toLowerCase()]: password },
        })),

      clearSavedPasswords: () => set({ savedPasswords: {} }),
    }),
    {
      name: 'org-draft',
      storage: createJSONStorage(() => localStorage),
      // DO NOT persist `savedPasswords` or `sessionPasswords` — both contain
      // plaintext employee passwords. Admins recover passwords via the Reset
      // CTA fallback after a refresh. (Step D batch-2 S2.)
      partialize: (state) => ({
        departments: state.departments,
        employees: state.employees,
        passwords: state.passwords,
        savedSnapshot: state.savedSnapshot,
        accountStatus: state.accountStatus,
      }),
      onRehydrateStorage: () => (state) => {
        // Fire after rehydration completes so UI can wait for client-only draft.
        state?.setHydrated(true);
      },
    }
  )
);

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export function selectIsDirty(s: OrgDraftStore): boolean {
  if (!s.hydrated) return false;
  if (s.departments.length === 0 && s.employees.length === 0) return false;
  const current: DraftSnapshot = { departments: s.departments, employees: s.employees };
  if (!s.savedSnapshot) return true; // never saved and we have content
  return !deepEqualSnapshot(current, s.savedSnapshot);
}

export function selectDirtyCount(s: OrgDraftStore): number {
  if (!selectIsDirty(s)) return 0;
  const base = s.savedSnapshot ?? { departments: [], employees: [] };
  const curEmpMap = new Map(s.employees.map((e) => [e.id, e]));
  const baseEmpMap = new Map(base.employees.map((e) => [e.id, e]));
  let changes = 0;
  for (const [id, emp] of curEmpMap) {
    const b = baseEmpMap.get(id);
    if (!b || JSON.stringify(b) !== JSON.stringify(emp)) changes += 1;
  }
  for (const [id] of baseEmpMap) if (!curEmpMap.has(id)) changes += 1;

  const curDeptMap = new Map(s.departments.map((d) => [d.id, d]));
  const baseDeptMap = new Map(base.departments.map((d) => [d.id, d]));
  for (const [id, d] of curDeptMap) {
    const b = baseDeptMap.get(id);
    if (!b || JSON.stringify(b) !== JSON.stringify(d)) changes += 1;
  }
  for (const [id] of baseDeptMap) if (!curDeptMap.has(id)) changes += 1;

  return changes;
}
