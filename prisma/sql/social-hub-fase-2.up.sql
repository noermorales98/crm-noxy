-- Social Hub, fase 2. Solo AÑADE: no borra ni cambia datos existentes y todas las columnas nuevas tienen valor por defecto o aceptan NULL.
-- Aplicar ANTES de desplegar código que las use (constitución #15). No se aplica sin el OK de la dueña.
-- Nota: MySQL no admite ADD COLUMN IF NOT EXISTS; si falla a medias, mira qué columnas ya existen y corre solo las que faltan.

ALTER TABLE `Notification` MODIFY COLUMN `type` ENUM('NEW_EMAIL','NEW_CONTACT','NEW_FORM_LEAD','APPOINTMENT_REMINDER','DIGEST_ERROR','STORAGE_ALERT','SOCIAL_ACCOUNT_RECONNECT','SOCIAL_POST_FAILED') NOT NULL;

-- Formato de la publicación: POST (imagen o carrusel) | REEL | STORY | VIDEO. Las filas de la fase 1 quedan como POST.
ALTER TABLE `SocialPost` ADD COLUMN `kind` VARCHAR(16) NOT NULL DEFAULT 'POST';

-- Clase del último fallo de un destino: PERMANENT | TRANSIENT | UNKNOWN | RECONNECT. Vacía en filas de la fase 1.
ALTER TABLE `SocialPostTarget` ADD COLUMN `failKind` VARCHAR(16) NULL;

-- Duración del video en segundos (la lee el navegador; solo informativa para el CRM).
ALTER TABLE `SocialMedia` ADD COLUMN `durationSec` INT NULL;

-- Vigilancia diaria del acceso de cada cuenta.
ALTER TABLE `SocialAccount`
  ADD COLUMN `tokenCheckedAt` DATETIME(3) NULL,
  ADD COLUMN `tokenExpiresAt` DATETIME(3) NULL,
  ADD COLUMN `reconnectNotifiedAt` DATETIME(3) NULL;

-- Marca de los pasos diarios (acceso y reconciliación): evita repetirlos antes de 24 h aunque el cron corra cada 5 min.
CREATE TABLE IF NOT EXISTS `SocialJobRun` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `name` VARCHAR(64) NOT NULL,
 `lastRunAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `SocialJobRun_name_key` (`name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
