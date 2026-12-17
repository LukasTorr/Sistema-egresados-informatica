ALTER TABLE `egresado_correo`
ADD CONSTRAINT `egresado_correo_siempre_principal` CHECK (`es_principal` = TRUE);
