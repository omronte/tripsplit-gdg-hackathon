CREATE TABLE "companion" (
	"id" text PRIMARY KEY NOT NULL,
	"journey_id" text NOT NULL,
	"person_id" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"active_from" date NOT NULL,
	"active_until" date,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost" (
	"id" text PRIMARY KEY NOT NULL,
	"journey_id" text NOT NULL,
	"title" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"category" text NOT NULL,
	"spent_on" date NOT NULL,
	"payer_id" text NOT NULL,
	"split_type" text DEFAULT 'equal' NOT NULL,
	"participant_ids" jsonb NOT NULL,
	"split_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journey" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"origin" text NOT NULL,
	"destination" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"join_code" text NOT NULL,
	"budget_minor" bigint,
	"owner_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "waypoint" (
	"id" text PRIMARY KEY NOT NULL,
	"journey_id" text NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	"mode_from_previous" text,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "companion" ADD CONSTRAINT "companion_journey_id_journey_id_fk" FOREIGN KEY ("journey_id") REFERENCES "public"."journey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companion" ADD CONSTRAINT "companion_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost" ADD CONSTRAINT "cost_journey_id_journey_id_fk" FOREIGN KEY ("journey_id") REFERENCES "public"."journey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost" ADD CONSTRAINT "cost_payer_id_companion_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."companion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journey" ADD CONSTRAINT "journey_owner_id_person_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."person"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waypoint" ADD CONSTRAINT "waypoint_journey_id_journey_id_fk" FOREIGN KEY ("journey_id") REFERENCES "public"."journey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "companion_journey_idx" ON "companion" USING btree ("journey_id");--> statement-breakpoint
CREATE UNIQUE INDEX "companion_person_journey_idx" ON "companion" USING btree ("journey_id","person_id");--> statement-breakpoint
CREATE INDEX "cost_journey_date_idx" ON "cost" USING btree ("journey_id","spent_on");--> statement-breakpoint
CREATE UNIQUE INDEX "journey_code_idx" ON "journey" USING btree ("join_code");--> statement-breakpoint
CREATE INDEX "waypoint_order_idx" ON "waypoint" USING btree ("journey_id","position");