-- Cada actividad conserva una sesión inicial y sus registros existentes se migran.
CREATE TABLE `sesion_actividad` (
    `id_sesion` INTEGER NOT NULL AUTO_INCREMENT,
    `id_actividad` INTEGER NOT NULL,
    `titulo` VARCHAR(150) NOT NULL,
    `fecha_inicio` DATETIME(3) NOT NULL,
    `fecha_termino` DATETIME(3) NULL,
    `lugar` VARCHAR(150) NULL,
    `codigo_asistencia` VARCHAR(8) NOT NULL,

    UNIQUE INDEX `sesion_actividad_codigo_asistencia_key`(`codigo_asistencia`),
    INDEX `sesion_actividad_id_actividad_fecha_inicio_idx`(`id_actividad`, `fecha_inicio`),
    PRIMARY KEY (`id_sesion`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `sesion_actividad`
    (`id_actividad`, `titulo`, `fecha_inicio`, `fecha_termino`, `lugar`, `codigo_asistencia`)
SELECT
    `id_actividad`,
    'Sesión 1',
    `fecha_inicio`,
    `fecha_termino`,
    `lugar`,
    COALESCE(
        `codigo_asistencia`,
        CONCAT('S', LPAD(UPPER(CONV(`id_actividad`, 10, 36)), 7, '0'))
    )
FROM `actividad`;

CREATE TABLE `inscripcion_actividad` (
    `id_inscripcion` INTEGER NOT NULL AUTO_INCREMENT,
    `id_actividad` INTEGER NOT NULL,
    `id_egresado` INTEGER NOT NULL,
    `fecha_registro` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `inscripcion_actividad_id_actividad_id_egresado_key`(`id_actividad`, `id_egresado`),
    PRIMARY KEY (`id_inscripcion`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `inscripcion_actividad` (`id_actividad`, `id_egresado`, `fecha_registro`)
SELECT `id_actividad`, `id_egresado`, `fecha_registro`
FROM `asistencia`;

CREATE TABLE `asistencia_actividad` (
    `id_asistencia` INTEGER NOT NULL AUTO_INCREMENT,
    `id_sesion` INTEGER NOT NULL,
    `id_egresado` INTEGER NOT NULL,
    `asistio` BOOLEAN NOT NULL DEFAULT false,
    `fecha_registro` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `asistencia_actividad_id_sesion_id_egresado_key`(`id_sesion`, `id_egresado`),
    PRIMARY KEY (`id_asistencia`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `asistencia_actividad` (`id_sesion`, `id_egresado`, `asistio`, `fecha_registro`)
SELECT `sesion_actividad`.`id_sesion`, `asistencia`.`id_egresado`, `asistencia`.`asistio`, `asistencia`.`fecha_registro`
FROM `asistencia`
INNER JOIN `sesion_actividad` USING (`id_actividad`);

ALTER TABLE `sesion_actividad`
    ADD CONSTRAINT `sesion_actividad_id_actividad_fkey`
    FOREIGN KEY (`id_actividad`) REFERENCES `actividad`(`id_actividad`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `inscripcion_actividad`
    ADD CONSTRAINT `inscripcion_actividad_id_actividad_fkey`
    FOREIGN KEY (`id_actividad`) REFERENCES `actividad`(`id_actividad`)
    ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `inscripcion_actividad_id_egresado_fkey`
    FOREIGN KEY (`id_egresado`) REFERENCES `egresado`(`id_egresado`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `asistencia_actividad`
    ADD CONSTRAINT `asistencia_actividad_id_sesion_fkey`
    FOREIGN KEY (`id_sesion`) REFERENCES `sesion_actividad`(`id_sesion`)
    ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `asistencia_actividad_id_egresado_fkey`
    FOREIGN KEY (`id_egresado`) REFERENCES `egresado`(`id_egresado`)
    ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE `asistencia`;
DROP INDEX `actividad_codigo_asistencia_key` ON `actividad`;
ALTER TABLE `actividad` DROP COLUMN `codigo_asistencia`;
