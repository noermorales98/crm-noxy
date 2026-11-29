-- Estado de sincronización de correo por cuenta (solo agrega columnas opcionales). Aplicar ANTES de desplegar el código.
ALTER TABLE `Company`
 ADD COLUMN `lastEmailSyncAt` DATETIME(3) NULL,
 ADD COLUMN `emailSyncAttemptAt` DATETIME(3) NULL,
 ADD COLUMN `emailSyncLockUntil` DATETIME(3) NULL;
