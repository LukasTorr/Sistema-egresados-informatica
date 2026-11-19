-- Comunicaciones: el año de egreso pasa a ser un rango (desde/hasta). Se conserva lo ya publicado.
ALTER TABLE `comunicacion`
    ADD COLUMN `anio_egreso_desde` INTEGER NULL,
    ADD COLUMN `anio_egreso_hasta` INTEGER NULL,
    ADD COLUMN `correos_enviados` INTEGER NOT NULL DEFAULT 0;

UPDATE `comunicacion` SET `anio_egreso_desde` = `anio_egreso`, `anio_egreso_hasta` = `anio_egreso`
WHERE `anio_egreso` IS NOT NULL;

ALTER TABLE `comunicacion` DROP COLUMN `anio_egreso`;

-- CreateTable
CREATE TABLE `actividad` (
    `id_actividad` INTEGER NOT NULL AUTO_INCREMENT,
    `id_cuenta_autor` INTEGER NOT NULL,
    `nombre` VARCHAR(150) NOT NULL,
    `objetivo` TEXT NOT NULL,
    `descripcion` TEXT NULL,
    `tipo` ENUM('ENCUENTRO_EGRESADOS', 'CHARLA', 'TALLER', 'SEMINARIO', 'FERIA_LABORAL', 'OTRO') NOT NULL,
    `lugar` VARCHAR(150) NULL,
    `fecha_inicio` DATETIME(3) NOT NULL,
    `fecha_termino` DATETIME(3) NULL,
    `fecha_creacion` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `actividad_fecha_inicio_idx`(`fecha_inicio`),
    PRIMARY KEY (`id_actividad`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `asistencia` (
    `id_asistencia` INTEGER NOT NULL AUTO_INCREMENT,
    `id_actividad` INTEGER NOT NULL,
    `id_egresado` INTEGER NOT NULL,
    `asistio` BOOLEAN NOT NULL DEFAULT false,
    `fecha_registro` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `asistencia_id_actividad_id_egresado_key`(`id_actividad`, `id_egresado`),
    PRIMARY KEY (`id_asistencia`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `informe_cierre` (
    `id_informe` INTEGER NOT NULL AUTO_INCREMENT,
    `id_actividad` INTEGER NOT NULL,
    `id_cuenta_autor` INTEGER NOT NULL,
    `objetivo` TEXT NOT NULL,
    `flujo` TEXT NOT NULL,
    `resultados` TEXT NULL,
    `observaciones` TEXT NULL,
    `total_inscritos` INTEGER NOT NULL DEFAULT 0,
    `total_asistentes` INTEGER NOT NULL DEFAULT 0,
    `porcentaje_asistencia` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `fecha_generacion` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `fecha_actualizacion` DATETIME(3) NOT NULL,

    UNIQUE INDEX `informe_cierre_id_actividad_key`(`id_actividad`),
    PRIMARY KEY (`id_informe`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `archivo_informe` (
    `id_archivo` INTEGER NOT NULL AUTO_INCREMENT,
    `id_informe` INTEGER NOT NULL,
    `tipo` ENUM('INFORME', 'EVIDENCIA') NOT NULL,
    `nombre_original` VARCHAR(255) NOT NULL,
    `nombre_guardado` VARCHAR(255) NOT NULL,
    `mime` VARCHAR(100) NOT NULL,
    `tamano` INTEGER NOT NULL,
    `descripcion` VARCHAR(255) NULL,
    `fecha_subida` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `archivo_informe_nombre_guardado_key`(`nombre_guardado`),
    PRIMARY KEY (`id_archivo`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `encuesta` (
    `id_encuesta` INTEGER NOT NULL AUTO_INCREMENT,
    `id_actividad` INTEGER NULL,
    `id_cuenta_autor` INTEGER NOT NULL,
    `titulo` VARCHAR(150) NOT NULL,
    `descripcion` TEXT NULL,
    `modalidad` ENUM('PLATAFORMA', 'FORMS') NOT NULL,
    `url_forms` VARCHAR(500) NULL,
    `fecha_cierre` DATETIME(3) NULL,
    `activa` BOOLEAN NOT NULL DEFAULT true,
    `fecha_creacion` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id_encuesta`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pregunta` (
    `id_pregunta` INTEGER NOT NULL AUTO_INCREMENT,
    `id_encuesta` INTEGER NOT NULL,
    `orden` INTEGER NOT NULL,
    `enunciado` VARCHAR(500) NOT NULL,
    `tipo` ENUM('TEXTO', 'SI_NO', 'ESCALA', 'OPCION_MULTIPLE') NOT NULL,
    `opciones` JSON NULL,
    `obligatoria` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id_pregunta`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `respuesta_encuesta` (
    `id_respuesta` INTEGER NOT NULL AUTO_INCREMENT,
    `id_encuesta` INTEGER NOT NULL,
    `id_egresado` INTEGER NOT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `respuesta_encuesta_id_encuesta_id_egresado_key`(`id_encuesta`, `id_egresado`),
    PRIMARY KEY (`id_respuesta`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `respuesta_pregunta` (
    `id_respuesta_pregunta` INTEGER NOT NULL AUTO_INCREMENT,
    `id_respuesta` INTEGER NOT NULL,
    `id_pregunta` INTEGER NOT NULL,
    `valor` TEXT NOT NULL,

    UNIQUE INDEX `respuesta_pregunta_id_respuesta_id_pregunta_key`(`id_respuesta`, `id_pregunta`),
    PRIMARY KEY (`id_respuesta_pregunta`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `actividad` ADD CONSTRAINT `actividad_id_cuenta_autor_fkey` FOREIGN KEY (`id_cuenta_autor`) REFERENCES `cuenta`(`id_cuenta`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asistencia` ADD CONSTRAINT `asistencia_id_actividad_fkey` FOREIGN KEY (`id_actividad`) REFERENCES `actividad`(`id_actividad`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asistencia` ADD CONSTRAINT `asistencia_id_egresado_fkey` FOREIGN KEY (`id_egresado`) REFERENCES `egresado`(`id_egresado`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `informe_cierre` ADD CONSTRAINT `informe_cierre_id_actividad_fkey` FOREIGN KEY (`id_actividad`) REFERENCES `actividad`(`id_actividad`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `informe_cierre` ADD CONSTRAINT `informe_cierre_id_cuenta_autor_fkey` FOREIGN KEY (`id_cuenta_autor`) REFERENCES `cuenta`(`id_cuenta`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `archivo_informe` ADD CONSTRAINT `archivo_informe_id_informe_fkey` FOREIGN KEY (`id_informe`) REFERENCES `informe_cierre`(`id_informe`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encuesta` ADD CONSTRAINT `encuesta_id_actividad_fkey` FOREIGN KEY (`id_actividad`) REFERENCES `actividad`(`id_actividad`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `encuesta` ADD CONSTRAINT `encuesta_id_cuenta_autor_fkey` FOREIGN KEY (`id_cuenta_autor`) REFERENCES `cuenta`(`id_cuenta`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pregunta` ADD CONSTRAINT `pregunta_id_encuesta_fkey` FOREIGN KEY (`id_encuesta`) REFERENCES `encuesta`(`id_encuesta`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `respuesta_encuesta` ADD CONSTRAINT `respuesta_encuesta_id_encuesta_fkey` FOREIGN KEY (`id_encuesta`) REFERENCES `encuesta`(`id_encuesta`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `respuesta_encuesta` ADD CONSTRAINT `respuesta_encuesta_id_egresado_fkey` FOREIGN KEY (`id_egresado`) REFERENCES `egresado`(`id_egresado`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `respuesta_pregunta` ADD CONSTRAINT `respuesta_pregunta_id_respuesta_fkey` FOREIGN KEY (`id_respuesta`) REFERENCES `respuesta_encuesta`(`id_respuesta`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `respuesta_pregunta` ADD CONSTRAINT `respuesta_pregunta_id_pregunta_fkey` FOREIGN KEY (`id_pregunta`) REFERENCES `pregunta`(`id_pregunta`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Especialidades: se agrega Ciencia de Datos y se quita Ejecución.
INSERT IGNORE INTO `especialidad` (`nombre`) VALUES ('Ingeniería en Ciencia de Datos');

-- Los egresados y comunicaciones que estaban en Ejecución quedan sin especialidad
-- (la Secretaría puede reasignarlos desde el directorio).
UPDATE `egresado` SET `id_especialidad` = NULL
WHERE `id_especialidad` IN (SELECT `id_especialidad` FROM (SELECT `id_especialidad` FROM `especialidad` WHERE `nombre` LIKE '%Ejecuci%n%') AS e);

UPDATE `comunicacion` SET `id_especialidad` = NULL
WHERE `id_especialidad` IN (SELECT `id_especialidad` FROM (SELECT `id_especialidad` FROM `especialidad` WHERE `nombre` LIKE '%Ejecuci%n%') AS e);

DELETE FROM `especialidad` WHERE `nombre` LIKE '%Ejecuci%n%';

-- Actores del personal: Jefatura de Carrera (todos los permisos) y Secretaría.
UPDATE `cuenta` c JOIN `funcionario` f ON f.`id_cuenta` = c.`id_cuenta`
SET c.`rol` = 'ADMINISTRADOR'
WHERE f.`cargo` = 'JEFE_CARRERA';
