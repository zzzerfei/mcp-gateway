ALTER TABLE "users" ADD COLUMN "kind" text DEFAULT 'human' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_demo" integer DEFAULT 0 NOT NULL;