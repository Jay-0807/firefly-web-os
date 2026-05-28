/* eslint-disable no-console */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import * as schema from '../lib/db/schema';
// Step D batch-2 C1 regression follow-up: import from models (no server-only)
// instead of gateway, so this Node script doesn't crash on `import 'server-only'`.
import { DEFAULT_AGENT_MODEL } from '../lib/ai/models';

const { organizations, employees, departments, departmentMembers, agents, skills, agentSkills } = schema;

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  const [org] = await db
    .insert(organizations)
    .values({ name: 'Acme Inc (Demo)', slug: `acme-demo-${Date.now().toString(36)}` })
    .returning();
  console.log('[ok] org', org.id);

  const [salesDept] = await db.insert(departments).values({ orgId: org.id, name: 'Sales' }).returning();
  const [engDept] = await db.insert(departments).values({ orgId: org.id, name: 'Engineering' }).returning();
  const [opsDept] = await db.insert(departments).values({ orgId: org.id, name: 'Operations' }).returning();

  const roster = [
    { name: 'Jay Wen', title: 'CEO', email: 'jay@acme.test', role: 'owner' as const, dept: null },
    { name: 'Sara Lim', title: 'VP Sales', email: 'sara@acme.test', role: 'manager' as const, dept: salesDept.id },
    { name: 'Eric Park', title: 'VP Engineering', email: 'eric@acme.test', role: 'manager' as const, dept: engDept.id },
    { name: 'Owen Cho', title: 'VP Operations', email: 'owen@acme.test', role: 'manager' as const, dept: opsDept.id },
    { name: 'Alice Zhang', title: 'Sales Lead', email: 'alice@acme.test', role: 'employee' as const, dept: salesDept.id },
    { name: 'Bob Chen', title: 'Senior Engineer', email: 'bob@acme.test', role: 'employee' as const, dept: engDept.id },
    { name: 'Carol Davies', title: 'Product Designer', email: 'carol@acme.test', role: 'employee' as const, dept: engDept.id },
  ];

  type EmployeeRow = typeof employees.$inferSelect;
  const createdEmployees: EmployeeRow[] = [];
  for (const r of roster) {
    const [emp] = await db
      .insert(employees)
      .values({ orgId: org.id, name: r.name, email: r.email, title: r.title, role: r.role })
      .returning();
    createdEmployees.push(emp);

    if (r.dept) {
      await db.insert(departmentMembers).values({
        departmentId: r.dept,
        employeeId: emp.id,
        role: r.role === 'manager' ? 'head' : 'member',
      });
    }

    await db.insert(agents).values({
      orgId: org.id,
      ownerEmployeeId: emp.id,
      name: `${r.name.split(' ')[0]}'s Agent`,
      model: DEFAULT_AGENT_MODEL,
      status: 'draft',
    });
  }
  console.log('[ok] employees & draft agents:', createdEmployees.length);

  // Seed two company-level skills
  const [salesSkill] = await db
    .insert(skills)
    .values({
      orgId: org.id,
      source: 'company',
      name: 'sales-cold-outreach',
      description: 'B2B cold outreach script (v1)',
      frontmatter: { name: 'sales-cold-outreach', description: 'B2B cold outreach script', version: 1 },
      body: `# Sales Cold Outreach (v1)

## Instructions
1. Open with a specific observation about the prospect's recent work.
2. State the offer in one sentence.
3. Propose a low-commitment next step (15-min call).

## Guardrails
- Never cite fabricated numbers.
- Always respect unsubscribe requests.`,
    })
    .returning();

  const [reviewSkill] = await db
    .insert(skills)
    .values({
      orgId: org.id,
      source: 'company',
      name: 'eng-code-review',
      description: 'Engineering code review checklist (v1)',
      frontmatter: { name: 'eng-code-review', description: 'Code review checklist', version: 1 },
      body: `# Code Review (v1)

## Checklist
- Security: input validation, auth checks
- Correctness: edge cases, error handling
- Readability: naming, structure
- Test coverage`,
    })
    .returning();

  // Attach sales skill to Sara's agent; code-review skill to Eric's agent
  const allAgents = await db.select().from(agents);
  const saraAgent = allAgents.find((a) =>
    createdEmployees.find((e) => e.id === a.ownerEmployeeId && e.name === 'Sara Lim')
  );
  const ericAgent = allAgents.find((a) =>
    createdEmployees.find((e) => e.id === a.ownerEmployeeId && e.name === 'Eric Park')
  );
  if (saraAgent) {
    await db.insert(agentSkills).values({ agentId: saraAgent.id, skillId: salesSkill.id });
  }
  if (ericAgent) {
    await db.insert(agentSkills).values({ agentId: ericAgent.id, skillId: reviewSkill.id });
  }

  console.log('[ok] skills seeded');
  console.log('\nDemo organization ready. Sign in as any role after creating an account, then import or join this org.');
  console.log('Org id:', org.id);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
