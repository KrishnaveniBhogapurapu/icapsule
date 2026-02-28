ALTER TABLE "capsules" ADD COLUMN "cover_image_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "capsules" ADD COLUMN "tags_json" text DEFAULT '[]' NOT NULL;