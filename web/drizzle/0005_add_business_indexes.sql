CREATE INDEX CONCURRENTLY IF NOT EXISTS "employees_org_idx" ON "employees" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "employees_org_role_idx" ON "employees" USING btree ("org_id","role");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "agents_org_status_idx" ON "agents" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "agents_owner_idx" ON "agents" USING btree ("owner_employee_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "skills_org_source_idx" ON "skills" USING btree ("org_id","source");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "agent_skills_skill_idx" ON "agent_skills" USING btree ("skill_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "tasks_org_status_idx" ON "tasks" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "tasks_org_created_idx" ON "tasks" USING btree ("org_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "tasks_assignee_created_idx" ON "tasks" USING btree ("assignee_agent_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "a2a_org_created_idx" ON "a2a_messages" USING btree ("org_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "a2a_thread_created_idx" ON "a2a_messages" USING btree ("conversation_thread_id","created_at");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "a2a_sender_idx" ON "a2a_messages" USING btree ("sender_employee_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "a2a_receiver_idx" ON "a2a_messages" USING btree ("receiver_employee_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "a2a_sender_approval_pending_idx" ON "a2a_messages" USING btree ("org_id","sender_approval_status") WHERE sender_approval_required = true;--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "dept_members_emp_idx" ON "department_members" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "dept_members_dept_idx" ON "department_members" USING btree ("department_id");</content>
</invoke>