-- Social Hub: detalle saneado del error de Meta por destino (diagnóstico). Solo AÑADE una columna que acepta NULL: no toca datos.
-- Aplicar ANTES de desplegar el código que la usa (constitución #15): sin la columna, publicar y leer publicaciones falla. No se aplica sin el OK de la dueña.
ALTER TABLE `SocialPostTarget` ADD COLUMN `errorDetail` TEXT NULL;
