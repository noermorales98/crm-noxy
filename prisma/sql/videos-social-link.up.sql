-- «Videos registrados» integrado con Estadísticas de redes. Dos columnas nuevas en `Video`, sin tocar datos existentes.
-- Requiere que `SocialPostMetric` exista (social-metrics-meta.up.sql). Aplicar ANTES de desplegar el código que las usa (constitución #15).
ALTER TABLE `Video` ADD COLUMN `socialPostMetricId` VARCHAR(191) NULL, ADD COLUMN `source` VARCHAR(16) NULL;
ALTER TABLE `Video` ADD UNIQUE INDEX `Video_socialPostMetricId_key` (`socialPostMetricId`);
ALTER TABLE `Video` ADD CONSTRAINT `Video_socialPostMetricId_fkey` FOREIGN KEY (`socialPostMetricId`) REFERENCES `SocialPostMetric`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
