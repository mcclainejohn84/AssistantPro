CREATE TABLE "cambios" (
	"secuencia" bigserial PRIMARY KEY NOT NULL,
	"tabla" text NOT NULL,
	"registro_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"operacion" text NOT NULL,
	"dispositivo_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "capturas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"texto_original" text NOT NULL,
	"origen" text DEFAULT 'app' NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"resultado_tipo" text,
	"resultado_id" uuid,
	"error" text,
	"dispositivo_id" uuid
);
--> statement-breakpoint
CREATE TABLE "citas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"google_evento_id" text,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"lugar" text,
	"captura_id" uuid,
	CONSTRAINT "citas_google_evento_id_unique" UNIQUE("google_evento_id")
);
--> statement-breakpoint
CREATE TABLE "dispositivos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" text NOT NULL,
	"token_hash" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_acceso" timestamp with time zone,
	"revocado" boolean DEFAULT false NOT NULL,
	CONSTRAINT "dispositivos_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "notas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"texto" text NOT NULL,
	"etiquetas" text[] DEFAULT '{}'::text[] NOT NULL,
	"captura_id" uuid
);
--> statement-breakpoint
CREATE TABLE "recordatorios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"texto" text NOT NULL,
	"cuando" timestamp with time zone NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"captura_id" uuid
);
--> statement-breakpoint
ALTER TABLE "citas" ADD CONSTRAINT "citas_captura_id_capturas_id_fk" FOREIGN KEY ("captura_id") REFERENCES "public"."capturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas" ADD CONSTRAINT "notas_captura_id_capturas_id_fk" FOREIGN KEY ("captura_id") REFERENCES "public"."capturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD CONSTRAINT "recordatorios_captura_id_capturas_id_fk" FOREIGN KEY ("captura_id") REFERENCES "public"."capturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cambios_registro_idx" ON "cambios" USING btree ("tabla","registro_id");--> statement-breakpoint
CREATE INDEX "capturas_modificado_idx" ON "capturas" USING btree ("modificado_en");--> statement-breakpoint
CREATE INDEX "notas_modificado_idx" ON "notas" USING btree ("modificado_en");--> statement-breakpoint
CREATE INDEX "notas_etiquetas_idx" ON "notas" USING gin ("etiquetas");--> statement-breakpoint
CREATE INDEX "recordatorios_pendientes_idx" ON "recordatorios" USING btree ("estado","cuando");