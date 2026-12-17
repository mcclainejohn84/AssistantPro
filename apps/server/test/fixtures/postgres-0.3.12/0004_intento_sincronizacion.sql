ALTER TABLE "cuentas_google" ADD COLUMN "ultimo_error_motivo" text;--> statement-breakpoint
ALTER TABLE "cuentas_google" ADD COLUMN "ultimo_intento" timestamp with time zone;