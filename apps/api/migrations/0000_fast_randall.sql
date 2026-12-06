CREATE TABLE "api_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"key_hash" text NOT NULL,
	"key_prefix" text NOT NULL,
	"name" text NOT NULL,
	"team" text DEFAULT '' NOT NULL,
	"tool_role" text NOT NULL,
	"profile" text DEFAULT '' NOT NULL,
	"expires_at" bigint,
	"revoked" integer DEFAULT 0 NOT NULL,
	"revoked_at" bigint,
	"revoke_reason" text DEFAULT '' NOT NULL,
	"last_used_at" bigint,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"ts" bigint NOT NULL,
	"request_id" text NOT NULL,
	"event" text NOT NULL,
	"channel" text DEFAULT 'mcp' NOT NULL,
	"key_id" integer,
	"user_id" integer,
	"user_name" text,
	"team" text,
	"role" text,
	"session_id" text,
	"tool" text,
	"upstream" text,
	"args_digest" text,
	"args_full" text,
	"result_bytes" integer,
	"result_ok" integer DEFAULT 1 NOT NULL,
	"error_code" text,
	"error_msg" text,
	"duration_ms" integer,
	"queue_ms" integer,
	"sensitive" integer DEFAULT 0 NOT NULL,
	"redacted" integer DEFAULT 0 NOT NULL,
	"caller_ip" text,
	"client_info" text
);
--> statement-breakpoint
CREATE TABLE "backups" (
	"id" serial PRIMARY KEY NOT NULL,
	"filename" text NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "change_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"ts" bigint NOT NULL,
	"actor" text NOT NULL,
	"actor_ip" text DEFAULT '' NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"action" text NOT NULL,
	"before_json" text,
	"after_json" text,
	"diff_summary" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "circuit_breaker_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"ts" bigint NOT NULL,
	"upstream" text NOT NULL,
	"from_state" text NOT NULL,
	"to_state" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_codes" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" bigint NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"effect" text NOT NULL,
	"pattern" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"memo" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"name" text PRIMARY KEY NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_builtin" integer DEFAULT 0 NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tool_overrides" (
	"full_name" text PRIMARY KEY NOT NULL,
	"description" text,
	"enabled" integer DEFAULT 1 NOT NULL,
	"rate_qpm" integer,
	"cache_ttl_s" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tools_snapshot" (
	"full_name" text PRIMARY KEY NOT NULL,
	"upstream" text NOT NULL,
	"original_name" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"input_schema" text DEFAULT '{}' NOT NULL,
	"first_seen_at" bigint NOT NULL,
	"last_seen_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "upstreams" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"transport" text DEFAULT 'http' NOT NULL,
	"url" text,
	"headers_enc" text,
	"command" text,
	"args_json" text,
	"cwd" text,
	"env_enc" text,
	"sensitivity" text DEFAULT 'normal' NOT NULL,
	"enabled" integer DEFAULT 1 NOT NULL,
	"owner" text DEFAULT '' NOT NULL,
	"timeout_ms" integer DEFAULT 20000 NOT NULL,
	"concurrency" integer DEFAULT 20 NOT NULL,
	"remark" text DEFAULT '' NOT NULL,
	"last_status" text DEFAULT 'unknown' NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"last_checked_at" bigint,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"must_change_password" integer DEFAULT 0 NOT NULL,
	"admin_role" text DEFAULT 'viewer' NOT NULL,
	"tool_role" text DEFAULT 'intern' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_api_keys_hash" ON "api_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX "idx_api_keys_user" ON "api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_api_keys_prefix" ON "api_keys" USING btree ("key_prefix");--> statement-breakpoint
CREATE INDEX "idx_audit_ts" ON "audit_logs" USING btree ("ts");--> statement-breakpoint
CREATE INDEX "idx_audit_user_ts" ON "audit_logs" USING btree ("user_name","ts");--> statement-breakpoint
CREATE INDEX "idx_audit_tool_ts" ON "audit_logs" USING btree ("tool","ts");--> statement-breakpoint
CREATE INDEX "idx_audit_upstream_ts" ON "audit_logs" USING btree ("upstream","ts");--> statement-breakpoint
CREATE INDEX "idx_audit_request" ON "audit_logs" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "idx_change_ts" ON "change_logs" USING btree ("ts");--> statement-breakpoint
CREATE INDEX "idx_change_target" ON "change_logs" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_breaker_events_up_ts" ON "circuit_breaker_events" USING btree ("upstream","ts");--> statement-breakpoint
CREATE INDEX "idx_email_codes_email" ON "email_codes" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_rules_role_sort" ON "role_rules" USING btree ("role","sort");--> statement-breakpoint
CREATE INDEX "idx_snapshot_upstream" ON "tools_snapshot" USING btree ("upstream");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_upstreams_name" ON "upstreams" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_users_email" ON "users" USING btree ("email");