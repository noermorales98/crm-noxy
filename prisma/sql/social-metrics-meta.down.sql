-- Reversa de social-metrics-meta.up.sql. Pierde las métricas guardadas (se pueden volver a leer de la red, salvo la historia diaria).
DROP TABLE IF EXISTS `SocialPostMetric`;
DROP TABLE IF EXISTS `SocialAccountDaily`;
ALTER TABLE `SocialAccount` DROP COLUMN `insightsCheckedAt`, DROP COLUMN `insightsStatus`;
