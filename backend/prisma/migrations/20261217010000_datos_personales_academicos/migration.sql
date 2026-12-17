ALTER TABLE `egresado`
    ADD COLUMN `nombre_completo_original` VARCHAR(255) NULL,
    ADD COLUMN `sexo` ENUM('HOMBRE', 'MUJER') NULL,
    ADD COLUMN `fecha_nacimiento` DATE NULL,
    ADD COLUMN `fecha_titulacion` DATE NULL;

ALTER TABLE `comunicacion`
    ADD COLUMN `anio_titulacion_desde` INTEGER NULL,
    ADD COLUMN `anio_titulacion_hasta` INTEGER NULL;

-- Revierte solo el país inferido por la migración anterior, no los países confirmados después.
UPDATE `egresado` e
JOIN `_prisma_migrations` migracion ON migracion.`migration_name` = '20261211000000_pais_residencia'
SET e.`pais_residencia` = NULL
WHERE e.`pais_residencia` = 'CL'
  AND e.`fecha_creacion` <= migracion.`finished_at`
  AND NOT EXISTS (
    SELECT 1 FROM `movimiento_perfil` movimiento
    WHERE movimiento.`id_egresado` = e.`id_egresado`
      AND movimiento.`campo` = 'pais_residencia'
      AND movimiento.`fecha` >= migracion.`finished_at`
  );
