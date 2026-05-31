CREATE TABLE IF NOT EXISTS "business_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"rule_type" text NOT NULL,
	"name" text NOT NULL,
	"scope" text DEFAULT 'global' NOT NULL,
	"scope_task_id" uuid,
	"threshold" jsonb,
	"source" text,
	"min" real,
	"max" real,
	"version" integer DEFAULT 1 NOT NULL,
	"enabled_from" timestamp DEFAULT now() NOT NULL,
	"enabled_to" timestamp,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "status" SET DEFAULT 'active';--> statement-breakpoint
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_created_by_employees_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "business_rules_org_type_idx" ON "business_rules" USING btree ("org_id","rule_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "business_rules_enabled_idx" ON "business_rules" USING btree ("org_id","rule_type","enabled_from" DESC NULLS LAST);