-- Métricas de Instagram y Facebook (entrega 1 de Contenido conectado). Dos tablas nuevas y tres columnas nuevas en SocialAccount.
-- No toca datos existentes. NO aplicar sin el OK de la dueña, y SIEMPRE antes de desplegar el código que las usa (constitución #15).
-- Las tablas caen en cascada con la cuenta: desconectar o los avisos de eliminación de Meta las borran sin código extra.

ALTER TABLE `SocialAccount` ADD COLUMN `insightsStatus` VARCHAR(32) NULL, ADD COLUMN `insightsCheckedAt` DATETIME(3) NULL;

CREATE TABLE IF NOT EXISTS `SocialAccountDaily` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `accountId` VARCHAR(191) NOT NULL,
 `day` DATE NOT NULL,
 `followers` INT NULL,
 `mediaCount` INT NULL,
 `reach` INT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE INDEX `SocialAccountDaily_accountId_day_key` (`accountId`,`day`),
 INDEX `SocialAccountDaily_organizationId_day_idx` (`organizationId`,`day`),
 CONSTRAINT `SocialAccountDaily_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `SocialAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `SocialPostMetric` (
 `id` VARCHAR(191) NOT NULL PRIMARY KEY,
 `organizationId` VARCHAR(191) NOT NULL,
 `contentClientId` VARCHAR(191) NOT NULL,
 `accountId` VARCHAR(191) NOT NULL,
 `network` VARCHAR(32) NOT NULL,
 `externalId` VARCHAR(191) NOT NULL,
 `mediaType` VARCHAR(32) NOT NULL,
 `permalink` TEXT NULL,
 `caption` TEXT NULL,
 `thumbnailUrl` TEXT NULL,
 `publishedAt` DATETIME(3) NOT NULL,
 `views` INT NULL,
 `reach` INT NULL,
 `likes` INT NULL,
 `comments` INT NULL,
 `saves` INT NULL,
 `shares` INT NULL,
 `interactions` INT NULL,
 `measuredAt` DATETIME(3) NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `SocialPostMetric_accountId_externalId_key` (`accountId`,`externalId`),
 INDEX `SocialPostMetric_organizationId_contentClientId_publishedAt_idx` (`organizationId`,`contentClientId`,`publishedAt`),
 CONSTRAINT `SocialPostMetric_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `SocialAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
