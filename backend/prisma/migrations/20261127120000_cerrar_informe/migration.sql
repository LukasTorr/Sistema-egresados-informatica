-- Cierre del informe: al cerrarlo se bloquea su edición y se archiva el PDF generado.
ALTER TABLE `informe_cierre` ADD COLUMN `fecha_cierre` DATETIME(3) NULL;
