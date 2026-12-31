-- Docs: qué archivo local corresponde a cada documento sincronizado por MCP. Tabla nueva; no toca nada de lo que hay.
-- Aplicar ANTES de desplegar el código que la usa: sin ella falla sync_kb_folder (el resto de Docs sigue funcionando).
CREATE TABLE `KbFileLink` (
  `pageId` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `folderId` VARCHAR(191) NOT NULL,
  `path` VARCHAR(500) NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `version` VARCHAR(40) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `KbFileLink_organizationId_folderId_idx`(`organizationId`, `folderId`),
  PRIMARY KEY (`pageId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `KbFileLink` ADD CONSTRAINT `KbFileLink_pageId_fkey` FOREIGN KEY (`pageId`) REFERENCES `KbPage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
