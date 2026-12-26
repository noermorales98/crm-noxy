-- Docs: papelera de 30 días y documentos sacados de notas de citas. Aditivo y nulo por defecto.
-- Aplicar ANTES de desplegar el código que lo usa: sin estas columnas, Docs no se puede leer.
ALTER TABLE `KbPage`
  ADD COLUMN `deletedAt` DATETIME(3) NULL,
  ADD COLUMN `trashRootId` VARCHAR(191) NULL,
  ADD COLUMN `sourceNoteId` VARCHAR(191) NULL,
  ADD COLUMN `sourceAppointmentId` VARCHAR(191) NULL,
  ADD COLUMN `systemKey` VARCHAR(40) NULL;
CREATE UNIQUE INDEX `KbPage_organizationId_sourceNoteId_key` ON `KbPage`(`organizationId`, `sourceNoteId`);
CREATE INDEX `KbPage_organizationId_deletedAt_idx` ON `KbPage`(`organizationId`, `deletedAt`);
CREATE INDEX `KbPage_trashRootId_idx` ON `KbPage`(`trashRootId`);
