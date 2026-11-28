-- 0.3.4: el usuario propietario vuelve a ser la demo del modo local.
-- Hasta la 0.3.3, el administrador se quedaba con él (y con los datos de ejemplo) al entrar con
-- Google por primera vez. Ahora entra con una cuenta nueva y vacía, y la demo sigue en el modo local.
-- Si el propietario ya estaba enlazado a una cuenta de Google, se desenlaza. Si no, solo cambia su rol.

-- Los eventos que llegaron desde Google Calendar son de la cuenta de Google, no de la demo: se quitan
-- (vuelven a la cuenta nueva al sincronizar).
DELETE FROM "cambios"
WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001'
  AND "tabla" = 'citas'
  AND "registro_id" IN (
    SELECT "id" FROM "citas"
    WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001' AND "google_evento_id" IS NOT NULL
  );--> statement-breakpoint
DELETE FROM "citas"
WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001' AND "google_evento_id" IS NOT NULL;--> statement-breakpoint
UPDATE "citas" SET "google_pendiente" = false, "google_etag" = NULL
WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001';--> statement-breakpoint

-- La conexión con Google Calendar (tokens cifrados) era de la cuenta de Google.
DELETE FROM "cuentas_google" WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001';--> statement-breakpoint

-- Si estaba enlazado a Google, sus sesiones eran de esa cuenta: dejan de valer.
UPDATE "dispositivos" SET "revocado" = true
WHERE "usuario_id" = '00000000-0000-4000-8000-000000000001'
  AND EXISTS (
    SELECT 1 FROM "usuarios"
    WHERE "id" = '00000000-0000-4000-8000-000000000001' AND "google_sub" IS NOT NULL
  );--> statement-breakpoint

-- La demo local no es una cuenta de Google ni administra nada: invitar es cosa de la cuenta de Google.
UPDATE "usuarios"
SET "google_sub" = NULL, "email" = 'propietario@local', "nombre" = NULL, "foto_url" = NULL, "rol" = 'usuario', "activo" = true
WHERE "id" = '00000000-0000-4000-8000-000000000001';
