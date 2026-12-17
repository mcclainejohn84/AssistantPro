CREATE TABLE "festivos" (
	"usuario_id" uuid NOT NULL,
	"id" text NOT NULL,
	"nombre" text NOT NULL,
	"detalle" text,
	"tipo" text NOT NULL,
	"fecha" date NOT NULL,
	"fecha_fin" date NOT NULL,
	"calendario" text NOT NULL,
	CONSTRAINT "festivos_usuario_id_id_pk" PRIMARY KEY("usuario_id","id")
);
--> statement-breakpoint
ALTER TABLE "cuentas_google" ADD COLUMN "festivos_actualizados_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "festivos" ADD CONSTRAINT "festivos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "festivos_fecha_idx" ON "festivos" USING btree ("usuario_id","fecha");