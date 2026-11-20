-- "¿Olvidaste tu contraseña?": códigos de 6 dígitos enviados por correo (solo se guarda el hash).
-- CreateTable
CREATE TABLE `codigo_recuperacion` (
    `id_codigo` INTEGER NOT NULL AUTO_INCREMENT,
    `id_cuenta` INTEGER NOT NULL,
    `codigo_hash` VARCHAR(255) NOT NULL,
    `expira` DATETIME(3) NOT NULL,
    `intentos` INTEGER NOT NULL DEFAULT 0,
    `fecha_uso` DATETIME(3) NULL,
    `fecha_creacion` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `codigo_recuperacion_id_cuenta_fecha_creacion_idx`(`id_cuenta`, `fecha_creacion`),
    PRIMARY KEY (`id_codigo`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `codigo_recuperacion` ADD CONSTRAINT `codigo_recuperacion_id_cuenta_fkey` FOREIGN KEY (`id_cuenta`) REFERENCES `cuenta`(`id_cuenta`) ON DELETE CASCADE ON UPDATE CASCADE;

