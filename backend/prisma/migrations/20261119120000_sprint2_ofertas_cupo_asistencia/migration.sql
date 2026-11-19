-- Sprint 2: ofertas laborales (HU-05/HU-06), cupo de actividades (HU-07)
-- y registro automático de asistencia con código (HU-08).

-- La Jefatura (cuenta ADMINISTRADOR) puede no tener ficha de funcionario,
-- así que la oferta guarda la cuenta que la publicó.
ALTER TABLE `oferta_laboral` DROP FOREIGN KEY `oferta_laboral_id_funcionario_fkey`;
ALTER TABLE `oferta_laboral` MODIFY `id_funcionario` INTEGER NULL,
    ADD COLUMN `id_cuenta_autor` INTEGER NULL,
    ADD COLUMN `descripcion` TEXT NULL,
    ADD COLUMN `ubicacion` VARCHAR(150) NULL,
    ADD COLUMN `activa` BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX `oferta_laboral_fecha_publicacion_idx` ON `oferta_laboral`(`fecha_publicacion`);
ALTER TABLE `oferta_laboral` ADD CONSTRAINT `oferta_laboral_id_funcionario_fkey` FOREIGN KEY (`id_funcionario`) REFERENCES `funcionario`(`id_funcionario`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `oferta_laboral` ADD CONSTRAINT `oferta_laboral_id_cuenta_autor_fkey` FOREIGN KEY (`id_cuenta_autor`) REFERENCES `cuenta`(`id_cuenta`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Actividades: cupo y código de asistencia
ALTER TABLE `actividad` ADD COLUMN `cupo` INTEGER NULL,
    ADD COLUMN `codigo_asistencia` VARCHAR(8) NULL;
CREATE UNIQUE INDEX `actividad_codigo_asistencia_key` ON `actividad`(`codigo_asistencia`);
