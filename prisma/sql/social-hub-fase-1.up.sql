-- Social Hub, fase 1. Crea 7 tablas nuevas y amplía el enum de Notification. No toca datos existentes.
-- Todas las tablas en utf8mb4 (emojis en captions). Ids cuid (VARCHAR(191)), fechas en UTC.
-- Orden: primero el enum, luego tablas sin dependencias, luego las que dependen de otras.
-- Re-ejecutable: CREATE TABLE IF NOT EXISTS (MySQL no revierte DDL; si falla a medias se puede volver a correr).

ALTER TABLE `Notification` MODIFY COLUMN `type` ENUM('NEW_EMAIL','NEW_CONTACT','NEW_FORM_LEAD','APPOINTMENT_REMINDER','DIGEST_ERROR','STORAGE_ALERT','SOCIAL_ACCOUNT_RECONNECT') NOT NULL;

CREATE TABLE IF NOT EXISTS `SocialAccount` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `contentClientId` VARCHAR(191) NOT NULL,
 `network` VARCHAR(32) NOT NULL,
 `externalId` VARCHAR(191) NOT NULL,
 `name` VARCHAR(191) NOT NULL,
 `metaUserId` VARCHAR(191) NULL,
 `accessTokenEnc` TEXT NULL,
 `scopes` TEXT NULL,
 `status` VARCHAR(32) NOT NULL DEFAULT 'CONNECTED',
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `SocialAccount_organizationId_network_externalId_key` (`organizationId`,`network`,`externalId`),
 INDEX `SocialAccount_contentClientId_idx` (`contentClientId`),
 INDEX `SocialAccount_metaUserId_idx` (`metaUserId`),
 CONSTRAINT `SocialAccount_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialAccount_contentClientId_fkey` FOREIGN KEY (`contentClientId`) REFERENCES `ContentClient`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SocialPost` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `contentClientId` VARCHAR(191) NOT NULL,
 `contentItemId` VARCHAR(191) NULL,
 `captionBase` TEXT NOT NULL,
 `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
 `scheduledAt` DATETIME(3) NULL,
 `publishedAt` DATETIME(3) NULL,
 `createdById` VARCHAR(191) NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 INDEX `SocialPost_organizationId_createdAt_idx` (`organizationId`,`createdAt`),
 INDEX `SocialPost_contentClientId_idx` (`contentClientId`),
 CONSTRAINT `SocialPost_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialPost_contentClientId_fkey` FOREIGN KEY (`contentClientId`) REFERENCES `ContentClient`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SocialPostTarget` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `postId` VARCHAR(191) NOT NULL,
 `accountId` VARCHAR(191) NOT NULL,
 `captionOverride` TEXT NULL,
 `mediaType` VARCHAR(32) NOT NULL DEFAULT 'IMAGE',
 `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
 `containerId` VARCHAR(191) NULL,
 `externalPostId` VARCHAR(191) NULL,
 `permalink` TEXT NULL,
 `error` TEXT NULL,
 `outcomeUnknown` BOOLEAN NOT NULL DEFAULT false,
 `attempts` INT NOT NULL DEFAULT 0,
 `claimToken` VARCHAR(191) NULL,
 `claimedAt` DATETIME(3) NULL,
 `nextCheckAt` DATETIME(3) NULL,
 `lastAttemptAt` DATETIME(3) NULL,
 `publishedAt` DATETIME(3) NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `SocialPostTarget_postId_accountId_key` (`postId`,`accountId`),
 INDEX `SocialPostTarget_organizationId_idx` (`organizationId`),
 INDEX `SocialPostTarget_accountId_idx` (`accountId`),
 INDEX `SocialPostTarget_status_nextCheckAt_idx` (`status`,`nextCheckAt`),
 CONSTRAINT `SocialPostTarget_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialPostTarget_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `SocialPost`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialPostTarget_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `SocialAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SocialMedia` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `contentClientId` VARCHAR(191) NOT NULL,
 `postId` VARCHAR(191) NULL,
 `r2Key` VARCHAR(191) NOT NULL,
 `url` TEXT NOT NULL,
 `kind` VARCHAR(32) NOT NULL DEFAULT 'IMAGE',
 `contentType` VARCHAR(64) NOT NULL,
 `sortOrder` INT NOT NULL DEFAULT 0,
 `width` INT NULL,
 `height` INT NULL,
 `bytes` INT NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `confirmedAt` DATETIME(3) NULL,
 `deletedAt` DATETIME(3) NULL,
 UNIQUE INDEX `SocialMedia_r2Key_key` (`r2Key`),
 INDEX `SocialMedia_organizationId_deletedAt_idx` (`organizationId`,`deletedAt`),
 INDEX `SocialMedia_postId_idx` (`postId`),
 INDEX `SocialMedia_contentClientId_idx` (`contentClientId`),
 CONSTRAINT `SocialMedia_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialMedia_contentClientId_fkey` FOREIGN KEY (`contentClientId`) REFERENCES `ContentClient`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `SocialMedia_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `SocialPost`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `StorageAlert` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `threshold` INT NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE INDEX `StorageAlert_organizationId_threshold_key` (`organizationId`,`threshold`),
 CONSTRAINT `StorageAlert_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SocialAuditLog` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `targetId` VARCHAR(191) NULL,
 `event` VARCHAR(64) NOT NULL,
 `detail` JSON NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX `SocialAuditLog_organizationId_createdAt_idx` (`organizationId`,`createdAt`),
 CONSTRAINT `SocialAuditLog_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `DataDeletionRequest` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `code` VARCHAR(64) NOT NULL,
 `metaUserId` VARCHAR(191) NOT NULL,
 `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `completedAt` DATETIME(3) NULL,
 UNIQUE INDEX `DataDeletionRequest_code_key` (`code`),
 INDEX `DataDeletionRequest_metaUserId_idx` (`metaUserId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
