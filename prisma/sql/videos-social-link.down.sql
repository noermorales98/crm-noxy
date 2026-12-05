-- Reversa de videos-social-link.up.sql. Los videos creados por la medición automática (source = 'SOCIAL') se borran primero: sin su publicación medida quedarían vacíos.
DELETE FROM `Video` WHERE `source` = 'SOCIAL';
ALTER TABLE `Video` DROP FOREIGN KEY `Video_socialPostMetricId_fkey`;
ALTER TABLE `Video` DROP INDEX `Video_socialPostMetricId_key`;
ALTER TABLE `Video` DROP COLUMN `source`, DROP COLUMN `socialPostMetricId`;
