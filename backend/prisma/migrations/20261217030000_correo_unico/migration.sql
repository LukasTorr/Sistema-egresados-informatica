-- Conserva el principal; si hay empate o ninguno, conserva el registro más antiguo.
CREATE TEMPORARY TABLE `_correos_canonicos` AS
SELECT c.`id_egresado`, c.`id_correo`, c.`correo`
FROM `egresado_correo` c
WHERE NOT EXISTS (
  SELECT 1 FROM `egresado_correo` otro
  WHERE otro.`id_egresado` = c.`id_egresado`
    AND (otro.`es_principal` > c.`es_principal`
      OR (otro.`es_principal` = c.`es_principal` AND otro.`id_correo` < c.`id_correo`))
);

-- Detiene la migración antes de borrar nada si el correo elegido pertenece a otra cuenta
-- o si dos cuentas quedarían con el mismo correo de acceso.
CREATE TEMPORARY TABLE `_guardia_correo` (`id` INTEGER PRIMARY KEY);
INSERT INTO `_guardia_correo` (`id`) VALUES (1);
INSERT INTO `_guardia_correo` (`id`)
SELECT 1 FROM `_correos_canonicos` c
JOIN `egresado` e ON e.`id_egresado` = c.`id_egresado`
JOIN `cuenta` otra ON otra.`correo` = c.`correo` AND otra.`id_cuenta` <> e.`id_cuenta`
WHERE e.`id_cuenta` IS NOT NULL
LIMIT 1;
INSERT INTO `_guardia_correo` (`id`)
SELECT 1 FROM `_correos_canonicos` c
JOIN `egresado` e ON e.`id_egresado` = c.`id_egresado`
WHERE e.`id_cuenta` IS NOT NULL
GROUP BY c.`correo` HAVING COUNT(*) > 1
LIMIT 1;

UPDATE `codigo_recuperacion` codigo
JOIN `egresado` e ON e.`id_cuenta` = codigo.`id_cuenta`
JOIN `_correos_canonicos` c ON c.`id_egresado` = e.`id_egresado`
JOIN `cuenta` cuenta ON cuenta.`id_cuenta` = e.`id_cuenta`
SET codigo.`fecha_uso` = CURRENT_TIMESTAMP(3)
WHERE cuenta.`correo` <> c.`correo` AND codigo.`fecha_uso` IS NULL;

UPDATE `cuenta` cuenta
JOIN `egresado` e ON e.`id_cuenta` = cuenta.`id_cuenta`
JOIN `_correos_canonicos` c ON c.`id_egresado` = e.`id_egresado`
SET cuenta.`correo` = c.`correo`, cuenta.`fecha_verificacion` = NULL
WHERE cuenta.`correo` <> c.`correo`;

DELETE extra FROM `egresado_correo` extra
JOIN `_correos_canonicos` c ON c.`id_egresado` = extra.`id_egresado`
WHERE extra.`id_correo` <> c.`id_correo`;

INSERT INTO `egresado_correo` (`id_egresado`, `correo`, `tipo`, `es_principal`)
SELECT e.`id_egresado`, cuenta.`correo`, 'PERSONAL', TRUE
FROM `egresado` e
JOIN `cuenta` cuenta ON cuenta.`id_cuenta` = e.`id_cuenta`
LEFT JOIN `_correos_canonicos` c ON c.`id_egresado` = e.`id_egresado`
WHERE c.`id_egresado` IS NULL;

UPDATE `egresado_correo` SET `es_principal` = TRUE WHERE `es_principal` = FALSE;
CREATE UNIQUE INDEX `egresado_correo_id_egresado_es_principal_key`
ON `egresado_correo` (`id_egresado`, `es_principal`);

DROP TEMPORARY TABLE `_guardia_correo`;
DROP TEMPORARY TABLE `_correos_canonicos`;
