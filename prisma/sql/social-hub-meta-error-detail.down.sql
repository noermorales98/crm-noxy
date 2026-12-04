-- Reversa de social-hub-meta-error-detail.up.sql. Pierde solo el detalle de diagnóstico de errores; el texto corto `error` se conserva.
ALTER TABLE `SocialPostTarget` DROP COLUMN `errorDetail`;
