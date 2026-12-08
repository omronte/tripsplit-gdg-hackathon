CREATE TABLE "idea_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"place_key" text NOT NULL,
	"ok" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "place_idea" (
	"place_key" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"data" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "idea_request" ADD CONSTRAINT "idea_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idea_request_user_idx" ON "idea_request" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idea_request_time_idx" ON "idea_request" USING btree ("created_at");