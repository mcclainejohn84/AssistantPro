CREATE TABLE "noticias_descartadas" (
	"usuario_id" uuid NOT NULL,
	"noticia_id" text NOT NULL,
	"descartada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "noticias_descartadas_usuario_id_noticia_id_pk" PRIMARY KEY("usuario_id","noticia_id")
);
--> statement-breakpoint
ALTER TABLE "intereses" ADD COLUMN "consultas" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
-- Las búsquedas en español e inglés de cada tema pasan a "consultas", por idioma.
UPDATE "intereses" SET "consultas" = jsonb_strip_nulls(jsonb_build_object('es', "consulta_es", 'en', "consulta_en"));--> statement-breakpoint
ALTER TABLE "noticias_descartadas" ADD CONSTRAINT "noticias_descartadas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "noticias_descartadas_fecha_idx" ON "noticias_descartadas" USING btree ("descartada_en");