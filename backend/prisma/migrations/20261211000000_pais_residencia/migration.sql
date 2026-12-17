-- AlterTable
ALTER TABLE `egresado`
    ADD COLUMN `pais_residencia` VARCHAR(2) NULL,
    ADD COLUMN `localidad_pendiente_revision` BOOLEAN NOT NULL DEFAULT false;

-- Los registros existentes con ciudad corresponden a Chile
UPDATE `egresado` SET `pais_residencia` = 'CL' WHERE `ciudad_residencia` IS NOT NULL;
