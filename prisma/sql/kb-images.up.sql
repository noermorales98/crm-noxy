-- Docs: imágenes subidas a una página. Tabla nueva; no toca nada de lo que hay.
-- Aplicar ANTES de desplegar el código que la usa: sin ella, subir y ver imágenes falla (el texto sigue funcionando).
CREATE TABLE `KbImage` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `pageId` VARCHAR(191) NOT NULL,
  `contentType` VARCHAR(20) NOT NULL,
  `size` INTEGER NOT NULL,
  `content` LONGBLOB NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `KbImage_pageId_idx`(`pageId`),
  INDEX `KbImage_organizationId_idx`(`organizationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `KbImage` ADD CONSTRAINT `KbImage_pageId_fkey` FOREIGN KEY (`pageId`) REFERENCES `KbPage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
