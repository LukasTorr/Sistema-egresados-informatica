-- Egreso y titulación son datos distintos; no se copian valores históricos.
ALTER TABLE `egresado` ADD COLUMN `anio_titulacion` INTEGER NULL;
CREATE INDEX `egresado_anio_titulacion_idx` ON `egresado`(`anio_titulacion`);
