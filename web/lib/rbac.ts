import 'server-only';

export type Role = 'owner' | 'admin' | 'manager' | 'employee' | 'auditor';

export const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 100,
  admin: 90,
  manager: 70,
  employee: 30,
  auditor: 20,
};

const PERMISSIONS: Record<string, Role[]> = {
  'org.update': ['owner', 'admin'],
  'agent.activate': ['owner', 'admin'],
  'agent.configure': ['owner', 'admin'],
  'agent.view.other': ['owner', 'admin', 'manager'],
  'agent.view.self': ['owner', 'admin', 'manager', 'employee'],
  'task.review': ['owner', 'admin', 'manager'],
  'task.submit': ['owner', 'admin', 'manager', 'employee'],
  'a2a.send': ['owner', 'admin', 'manager', 'employee'],
  'a2a.view.all': ['owner', 'admin', 'auditor'],
  'a2a.view.department': ['manager'],
  'a2a.view.self': ['owner', 'admin', 'manager', 'employee'],
  'sop.publish': ['owner', 'admin', 'manager'],
  'skill.manage.company': ['owner', 'admin'],
  'skill.manage.personal': ['owner', 'admin', 'manager', 'employee'],
  'knowledge.manage.company': ['owner', 'admin'],
  'audit.export': ['owner', 'admin', 'auditor'],
};

export function can(role: Role, action: string): boolean {
  const allowed = PERMISSIONS[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function requireRole(role: Role, minRole: Role): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[minRole];
}
