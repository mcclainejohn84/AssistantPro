ALTER TABLE "dispositivos" ADD COLUMN "sesion_activa" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "recordatorio_hash" text;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "recordatorio_caduca" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD CONSTRAINT "dispositivos_recordatorio_hash_unique" UNIQUE("recordatorio_hash");