-- Reversa de social-hub-fase-2.up.sql. Quita solo lo que añadió la fase 2; no toca nada de la fase 1.
-- Pierde: el formato de las publicaciones, la clase de los fallos, la duración de los videos y las marcas de vigilancia.
DROP TABLE IF EXISTS `SocialJobRun`;
ALTER TABLE `SocialAccount` DROP COLUMN `reconnectNotifiedAt`, DROP COLUMN `tokenExpiresAt`, DROP COLUMN `tokenCheckedAt`;
ALTER TABLE `SocialMedia` DROP COLUMN `durationSec`;
ALTER TABLE `SocialPostTarget` DROP COLUMN `failKind`;
ALTER TABLE `SocialPost` DROP COLUMN `kind`;
DELETE FROM `Notification` WHERE `type` = 'SOCIAL_POST_FAILED';
ALTER TABLE `Notification` MODIFY COLUMN `type` ENUM('NEW_EMAIL','NEW_CONTACT','NEW_FORM_LEAD','APPOINTMENT_REMINDER','DIGEST_ERROR','STORAGE_ALERT','SOCIAL_ACCOUNT_RECONNECT') NOT NULL;
