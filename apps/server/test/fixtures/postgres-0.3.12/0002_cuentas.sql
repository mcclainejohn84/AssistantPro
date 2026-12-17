CREATE TABLE "cuentas_google" (
	"usuario_id" uuid PRIMARY KEY NOT NULL,
	"refresh_token_cifrado" text,
	"alcances" text NOT NULL,
	"conectada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"calendario_sync_token" text,
	"ultima_sincronizacion" timestamp with time zone,
	"ultimo_error" text,
	"necesita_reconectar" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"invitado_por" uuid NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"aceptada_en" timestamp with time zone,
	"aceptada_por" uuid,
	"revocada" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"nombre" text,
	"foto_url" text,
	"google_sub" text,
	"rol" text DEFAULT 'usuario' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_acceso" timestamp with time zone,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email"),
	CONSTRAINT "usuarios_google_sub_unique" UNIQUE("google_sub")
);
--> statement-breakpoint
-- Dueño de los datos que ya había (0.2.x). En modo Google lo reclama el administrador al entrar.
INSERT INTO "usuarios" ("id", "email", "rol") VALUES ('00000000-0000-4000-8000-000000000001', 'propietario@local', 'admin');--> statement-breakpoint
ALTER TABLE "citas" DROP CONSTRAINT "citas_google_evento_id_unique";--> statement-breakpoint
DROP INDEX "capturas_modificado_idx";--> statement-breakpoint
DROP INDEX "citas_inicio_idx";--> statement-breakpoint
DROP INDEX "notas_modificado_idx";--> statement-breakpoint
DROP INDEX "puntos_creado_idx";--> statement-breakpoint
DROP INDEX "tareas_pendientes_idx";--> statement-breakpoint
ALTER TABLE "ajustes" DROP CONSTRAINT "ajustes_pkey";--> statement-breakpoint
ALTER TABLE "ajustes" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "ajustes" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "ajustes" ADD CONSTRAINT "ajustes_usuario_id_clave_pk" PRIMARY KEY("usuario_id","clave");--> statement-breakpoint
ALTER TABLE "cambios" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "cambios" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "capturas" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "capturas" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "citas" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "google_etag" text;--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "google_pendiente" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DELETE FROM "dispositivos";--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "usuario_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "plataforma" text;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "caduca_en" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "habito_registros" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "habito_registros" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "habitos" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "habitos" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "intereses" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "intereses" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "notas" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "notas" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "puntos" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "puntos" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "recordatorios" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tareas" ADD COLUMN "usuario_id" uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';--> statement-breakpoint
ALTER TABLE "tareas" ALTER COLUMN "usuario_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "cuentas_google" ADD CONSTRAINT "cuentas_google_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_invitado_por_usuarios_id_fk" FOREIGN KEY ("invitado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_aceptada_por_usuarios_id_fk" FOREIGN KEY ("aceptada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitaciones_email_idx" ON "invitaciones" USING btree ("email");--> statement-breakpoint
ALTER TABLE "ajustes" ADD CONSTRAINT "ajustes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cambios" ADD CONSTRAINT "cambios_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capturas" ADD CONSTRAINT "capturas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citas" ADD CONSTRAINT "citas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD CONSTRAINT "dispositivos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habito_registros" ADD CONSTRAINT "habito_registros_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habitos" ADD CONSTRAINT "habitos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intereses" ADD CONSTRAINT "intereses_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "puntos" ADD CONSTRAINT "puntos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD CONSTRAINT "recordatorios_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cambios_usuario_idx" ON "cambios" USING btree ("usuario_id","secuencia");--> statement-breakpoint
CREATE UNIQUE INDEX "citas_google_idx" ON "citas" USING btree ("usuario_id","google_evento_id");--> statement-breakpoint
CREATE INDEX "dispositivos_usuario_idx" ON "dispositivos" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "habito_registros_usuario_idx" ON "habito_registros" USING btree ("usuario_id","fecha");--> statement-breakpoint
CREATE INDEX "habitos_usuario_idx" ON "habitos" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "intereses_usuario_idx" ON "intereses" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "capturas_modificado_idx" ON "capturas" USING btree ("usuario_id","modificado_en");--> statement-breakpoint
CREATE INDEX "citas_inicio_idx" ON "citas" USING btree ("usuario_id","inicio");--> statement-breakpoint
CREATE INDEX "notas_modificado_idx" ON "notas" USING btree ("usuario_id","modificado_en");--> statement-breakpoint
CREATE INDEX "puntos_creado_idx" ON "puntos" USING btree ("usuario_id","creado_en");--> statement-breakpoint
CREATE INDEX "tareas_pendientes_idx" ON "tareas" USING btree ("usuario_id","completada","fecha_limite");