ALTER TABLE "knowledge_documents" ADD COLUMN "status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD COLUMN "error_message" text;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD COLUMN "retrieval_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD COLUMN "last_retrieved_at" timestamp;--> statement-breakpoint
ALTER TABLE "knowledge_documents" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;