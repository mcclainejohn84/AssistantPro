CREATE TABLE "ajustes" (
	"clave" text PRIMARY KEY NOT NULL,
	"valor" jsonb NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habito_registros" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"habito_id" uuid NOT NULL,
	"fecha" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habitos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"nombre" text NOT NULL,
	"objetivo" text,
	"icono" text DEFAULT 'heart' NOT NULL,
	"color" text DEFAULT 'verde' NOT NULL,
	"dias" integer[] DEFAULT '{1,2,3,4,5,6,7}'::integer[] NOT NULL,
	"archivado" boolean DEFAULT false NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intereses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"nombre" text NOT NULL,
	"consulta_es" text,
	"consulta_en" text,
	"color" text DEFAULT 'azul' NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "puntos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"puntos" integer NOT NULL,
	"descripcion" text NOT NULL,
	"referencia_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tareas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"modificado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"borrado" boolean DEFAULT false NOT NULL,
	"titulo" text NOT NULL,
	"descripcion" text,
	"lista" text DEFAULT 'Personal' NOT NULL,
	"prioridad" text DEFAULT 'media' NOT NULL,
	"fecha_limite" date,
	"completada" boolean DEFAULT false NOT NULL,
	"completada_en" timestamp with time zone,
	"captura_id" uuid
);
--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "descripcion" text;--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "categoria" text DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "citas" ADD COLUMN "todo_el_dia" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "habito_registros" ADD CONSTRAINT "habito_registros_habito_id_habitos_id_fk" FOREIGN KEY ("habito_id") REFERENCES "public"."habitos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_captura_id_capturas_id_fk" FOREIGN KEY ("captura_id") REFERENCES "public"."capturas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "habito_registros_dia_idx" ON "habito_registros" USING btree ("habito_id","fecha");--> statement-breakpoint
CREATE INDEX "puntos_creado_idx" ON "puntos" USING btree ("creado_en");--> statement-breakpoint
CREATE INDEX "puntos_referencia_idx" ON "puntos" USING btree ("referencia_id");--> statement-breakpoint
CREATE INDEX "tareas_pendientes_idx" ON "tareas" USING btree ("completada","fecha_limite");--> statement-breakpoint
CREATE INDEX "citas_inicio_idx" ON "citas" USING btree ("inicio");