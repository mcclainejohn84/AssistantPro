CREATE TABLE `ajustes` (
	`usuario_id` text NOT NULL,
	`clave` text NOT NULL,
	`valor` text NOT NULL,
	`modificado_en` integer NOT NULL,
	PRIMARY KEY(`usuario_id`, `clave`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `busquedas_noticias` (
	`usuario_id` text NOT NULL,
	`clave` text NOT NULL,
	`interes_id` text NOT NULL,
	`idioma` text NOT NULL,
	`texto` text NOT NULL,
	`noticias` text NOT NULL,
	`actualizado_en` integer NOT NULL,
	`pedida_en` integer NOT NULL,
	PRIMARY KEY(`usuario_id`, `clave`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`interes_id`) REFERENCES `intereses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `busquedas_noticias_renovar_idx` ON `busquedas_noticias` (`actualizado_en`);--> statement-breakpoint
CREATE TABLE `cambios` (
	`secuencia` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`usuario_id` text NOT NULL,
	`tabla` text NOT NULL,
	`registro_id` text NOT NULL,
	`version` integer NOT NULL,
	`operacion` text NOT NULL,
	`dispositivo_id` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `cambios_registro_idx` ON `cambios` (`tabla`,`registro_id`);--> statement-breakpoint
CREATE INDEX `cambios_usuario_idx` ON `cambios` (`usuario_id`,`secuencia`);--> statement-breakpoint
CREATE TABLE `capturas` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`texto_original` text NOT NULL,
	`origen` text DEFAULT 'app' NOT NULL,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`resultado_tipo` text,
	`resultado_id` text,
	`error` text,
	`dispositivo_id` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `capturas_modificado_idx` ON `capturas` (`usuario_id`,`modificado_en`);--> statement-breakpoint
CREATE TABLE `citas` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`google_evento_id` text,
	`google_etag` text,
	`google_pendiente` integer DEFAULT false NOT NULL,
	`titulo` text NOT NULL,
	`inicio` integer NOT NULL,
	`fin` integer NOT NULL,
	`lugar` text,
	`captura_id` text,
	`descripcion` text,
	`categoria` text DEFAULT 'personal' NOT NULL,
	`color` text,
	`icono` text,
	`todo_el_dia` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`captura_id`) REFERENCES `capturas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `citas_inicio_idx` ON `citas` (`usuario_id`,`inicio`);--> statement-breakpoint
CREATE UNIQUE INDEX `citas_google_idx` ON `citas` (`usuario_id`,`google_evento_id`);--> statement-breakpoint
CREATE TABLE `cuentas_google` (
	`usuario_id` text PRIMARY KEY NOT NULL,
	`refresh_token_cifrado` text,
	`alcances` text NOT NULL,
	`conectada_en` integer NOT NULL,
	`calendario_sync_token` text,
	`ultima_sincronizacion` integer,
	`ultimo_error` text,
	`ultimo_error_motivo` text,
	`ultimo_intento` integer,
	`necesita_reconectar` integer DEFAULT false NOT NULL,
	`festivos_actualizados_en` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `dispositivos` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`nombre` text NOT NULL,
	`plataforma` text,
	`token_hash` text NOT NULL,
	`creado_en` integer NOT NULL,
	`ultimo_acceso` integer,
	`caduca_en` integer NOT NULL,
	`revocado` integer DEFAULT false NOT NULL,
	`sesion_activa` integer DEFAULT true NOT NULL,
	`recordatorio_hash` text,
	`recordatorio_caduca` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dispositivos_token_hash_unique` ON `dispositivos` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `dispositivos_recordatorio_hash_unique` ON `dispositivos` (`recordatorio_hash`);--> statement-breakpoint
CREATE INDEX `dispositivos_usuario_idx` ON `dispositivos` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `festivos` (
	`usuario_id` text NOT NULL,
	`id` text NOT NULL,
	`nombre` text NOT NULL,
	`detalle` text,
	`tipo` text NOT NULL,
	`fecha` text NOT NULL,
	`fecha_fin` text NOT NULL,
	`calendario` text NOT NULL,
	PRIMARY KEY(`usuario_id`, `id`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `festivos_fecha_idx` ON `festivos` (`usuario_id`,`fecha`);--> statement-breakpoint
CREATE TABLE `habito_registros` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`habito_id` text NOT NULL,
	`fecha` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`habito_id`) REFERENCES `habitos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habito_registros_dia_idx` ON `habito_registros` (`habito_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `habito_registros_usuario_idx` ON `habito_registros` (`usuario_id`,`fecha`);--> statement-breakpoint
CREATE TABLE `habitos` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`nombre` text NOT NULL,
	`objetivo` text,
	`icono` text DEFAULT 'heart' NOT NULL,
	`color` text DEFAULT 'verde' NOT NULL,
	`dias` text NOT NULL,
	`archivado` integer DEFAULT false NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `habitos_usuario_idx` ON `habitos` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `intereses` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`nombre` text NOT NULL,
	`consultas` text NOT NULL,
	`color` text DEFAULT 'azul' NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `intereses_usuario_idx` ON `intereses` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `invitaciones` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`invitado_por` text NOT NULL,
	`creada_en` integer NOT NULL,
	`caduca_en` integer NOT NULL,
	`aceptada_en` integer,
	`aceptada_por` text,
	`revocada` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`invitado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`aceptada_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `invitaciones_email_idx` ON `invitaciones` (`email`);--> statement-breakpoint
CREATE TABLE `notas` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`texto` text NOT NULL,
	`etiquetas` text NOT NULL,
	`captura_id` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`captura_id`) REFERENCES `capturas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `notas_modificado_idx` ON `notas` (`usuario_id`,`modificado_en`);--> statement-breakpoint
CREATE TABLE `noticias_descartadas` (
	`usuario_id` text NOT NULL,
	`noticia_id` text NOT NULL,
	`descartada_en` integer NOT NULL,
	PRIMARY KEY(`usuario_id`, `noticia_id`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `noticias_descartadas_fecha_idx` ON `noticias_descartadas` (`descartada_en`);--> statement-breakpoint
CREATE TABLE `puntos` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`tipo` text NOT NULL,
	`puntos` integer NOT NULL,
	`descripcion` text NOT NULL,
	`referencia_id` text,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `puntos_creado_idx` ON `puntos` (`usuario_id`,`creado_en`);--> statement-breakpoint
CREATE INDEX `puntos_referencia_idx` ON `puntos` (`referencia_id`);--> statement-breakpoint
CREATE TABLE `recordatorios` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`texto` text NOT NULL,
	`cuando` integer NOT NULL,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`captura_id` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`captura_id`) REFERENCES `capturas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recordatorios_pendientes_idx` ON `recordatorios` (`estado`,`cuando`);--> statement-breakpoint
CREATE TABLE `solicitudes_acceso` (
	`id` text PRIMARY KEY NOT NULL,
	`state_hash` text,
	`nonce` text NOT NULL,
	`verificador_google` text NOT NULL,
	`desafio` text NOT NULL,
	`puerto` integer NOT NULL,
	`dispositivo` text NOT NULL,
	`plataforma` text NOT NULL,
	`creada_en` integer NOT NULL,
	`codigo_hash` text,
	`usuario_id` text,
	`resultado_en` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `solicitudes_acceso_state_hash_unique` ON `solicitudes_acceso` (`state_hash`);--> statement-breakpoint
CREATE INDEX `solicitudes_acceso_creada_idx` ON `solicitudes_acceso` (`creada_en`);--> statement-breakpoint
CREATE TABLE `tareas` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`creado_en` integer NOT NULL,
	`modificado_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`borrado` integer DEFAULT false NOT NULL,
	`titulo` text NOT NULL,
	`descripcion` text,
	`lista` text DEFAULT 'Personal' NOT NULL,
	`prioridad` text DEFAULT 'media' NOT NULL,
	`fecha_limite` text,
	`recordatorio` text,
	`completada` integer DEFAULT false NOT NULL,
	`completada_en` integer,
	`captura_id` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`captura_id`) REFERENCES `capturas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tareas_pendientes_idx` ON `tareas` (`usuario_id`,`completada`,`fecha_limite`);--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`nombre` text,
	`foto_url` text,
	`google_sub` text,
	`rol` text DEFAULT 'usuario' NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL,
	`ultimo_acceso` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_email_unique` ON `usuarios` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_google_sub_unique` ON `usuarios` (`google_sub`);--> statement-breakpoint
INSERT INTO `usuarios` (`id`, `email`, `rol`, `activo`, `creado_en`) VALUES ('00000000-0000-4000-8000-000000000001', 'propietario@local', 'usuario', 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
