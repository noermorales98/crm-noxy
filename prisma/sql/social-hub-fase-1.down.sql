-- Reversa de social-hub-fase-1.up.sql. Borra TODO lo del Social Hub: cuentas conectadas (hay que reconectar),
-- publicaciones registradas, avisos y auditoría. Los archivos del bucket no se tocan aquí.
-- Orden inverso a la creación (primero lo que depende de otras tablas).
DROP TABLE `DataDeletionRequest`;
DROP TABLE `SocialAuditLog`;
DROP TABLE `StorageAlert`;
DROP TABLE `SocialMedia`;
DROP TABLE `SocialPostTarget`;
DROP TABLE `SocialPost`;
DROP TABLE `SocialAccount`;
DELETE FROM `Notification` WHERE `type` IN ('STORAGE_ALERT','SOCIAL_ACCOUNT_RECONNECT');
ALTER TABLE `Notification` MODIFY COLUMN `type` ENUM('NEW_EMAIL','NEW_CONTACT','NEW_FORM_LEAD','APPOINTMENT_REMINDER','DIGEST_ERROR') NOT NULL;
