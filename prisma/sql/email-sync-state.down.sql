ALTER TABLE `Company`
 DROP COLUMN `lastEmailSyncAt`,
 DROP COLUMN `emailSyncAttemptAt`,
 DROP COLUMN `emailSyncLockUntil`;
