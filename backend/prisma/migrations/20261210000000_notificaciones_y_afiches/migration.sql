ALTER TABLE `oferta_laboral`
  ADD COLUMN `imagen_archivo` VARCHAR(255) NULL;

ALTER TABLE `comunicacion`
  ADD COLUMN `tipo_destino` ENUM('GENERAL', 'ACTIVIDAD', 'SESION', 'OFERTA', 'ENCUESTA') NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN `id_destino` INTEGER NULL;

CREATE TABLE `notificacion` (
  `id_notificacion` INTEGER NOT NULL AUTO_INCREMENT,
  `id_comunicacion` INTEGER NOT NULL,
  `id_egresado` INTEGER NOT NULL,
  `leida` BOOLEAN NOT NULL DEFAULT false,
  `fecha_lectura` DATETIME(3) NULL,
  `fecha_entrega` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `notificacion_id_egresado_leida_fecha_entrega_idx` (`id_egresado`, `leida`, `fecha_entrega`),
  UNIQUE INDEX `notificacion_id_comunicacion_id_egresado_key` (`id_comunicacion`, `id_egresado`),
  PRIMARY KEY (`id_notificacion`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `notificacion`
  ADD CONSTRAINT `notificacion_id_comunicacion_fkey`
  FOREIGN KEY (`id_comunicacion`) REFERENCES `comunicacion`(`id_comunicacion`)
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `notificacion_id_egresado_fkey`
  FOREIGN KEY (`id_egresado`) REFERENCES `egresado`(`id_egresado`)
  ON DELETE CASCADE ON UPDATE CASCADE;
