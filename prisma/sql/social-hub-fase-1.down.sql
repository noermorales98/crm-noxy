-- Reversa de social-hub-fase-1.up.sql. Borra TODO lo del Social Hub: cuentas conectadas (hay que reconectar),
-- publicaciones registradas, avisos y auditoría. Los archivos del bucket no se tocan aquí.
-- Orden inverso a la creación (primero lo que depende de otras tablas).
DROP TABLE IF EXISTS `DataDeletionRequest`;
DROP TABLE IF EXISTS `SocialAuditLog`;
DROP TABLE IF EXISTS `StorageAlert`;
DROP TABLE IF EXISTS `SocialMedia`;
DROP TABLE IF EXISTS `SocialPostTarget`;
DROP TABLE IF EXISTS `SocialPost`;
DROP TABLE IF EXISTS `SocialAccount`;
DELETE FROM `Notification` WHERE `type` IN ('STORAGE_ALERT','SOCIAL_ACCOUNT_RECONNECT');
ALTER TABLE `Notification` MODIFY COLUMN `type` ENUM('NEW_EMAIL','NEW_CONTACT','NEW_FORM_LEAD','APPOINTMENT_REMINDER','DIGEST_ERROR') NOT NULL;
