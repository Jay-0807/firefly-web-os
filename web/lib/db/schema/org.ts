import { pgTable, text, timestamp, uuid, primaryKey, index } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logoUrl: text('logo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    title: text('title'),
    avatarUrl: text('avatar_url'),
    status: text('status', { enum: ['active', 'archived'] }).default('active').notNull(),
    role: text('role', { enum: ['owner', 'admin', 'manager', 'employee', 'auditor'] }).default('employee').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    orgIdx: index('employees_org_idx').on(t.orgId),
    orgRoleIdx: index('employees_org_role_idx').on(t.orgId, t.role),
  })
);

export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  parentId: uuid('parent_id'),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departmentMembers = pgTable(
  'department_members',
  {
    departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'cascade' }).notNull(),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
    role: text('role', { enum: ['head', 'member'] }).default('member').notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.departmentId, t.employeeId] }),
    empIdx: index('dept_members_emp_idx').on(t.employeeId),
    deptIdx: index('dept_members_dept_idx').on(t.departmentId),
  })
);

export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  status: text('status', { enum: ['planning', 'active', 'done', 'archived'] }).default('planning').notNull(),
  startAt: timestamp('start_at'),
  endAt: timestamp('end_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectMembers = pgTable(
  'project_members',
  {
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }).notNull(),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
    role: text('role'),
  },
  (t) => ({ pk: primaryKey({ columns: [t.projectId, t.employeeId] }) })
);
