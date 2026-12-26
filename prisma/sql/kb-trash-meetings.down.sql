-- Reversa de kb-trash-meetings.up.sql.
-- OJO: lo que esté en la papelera volvería a verse como si no se hubiera borrado. Antes, recuperarlo o vaciarla:
--   DELETE FROM `KbPage` WHERE `deletedAt` IS NOT NULL;
DROP INDEX `KbPage_trashRootId_idx` ON `KbPage`;
DROP INDEX `KbPage_organizationId_deletedAt_idx` ON `KbPage`;
DROP INDEX `KbPage_organizationId_sourceNoteId_key` ON `KbPage`;
ALTER TABLE `KbPage` DROP COLUMN `systemKey`, DROP COLUMN `sourceAppointmentId`, DROP COLUMN `sourceNoteId`, DROP COLUMN `trashRootId`, DROP COLUMN `deletedAt`;
