-- Vistas de Inicio por persona (spec inicio-vistas). SOLO AÑADE: no toca ninguna tabla ni dato existente.
-- Aplicar ANTES de desplegar el código que la usa. Marcha atrás: prisma/rollback_dashboard_views.sql
-- Si la clave foránea falla por «collation», crea la tabla con el mismo CHARACTER SET / COLLATE que `User`.
CREATE TABLE `DashboardView` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(30) NOT NULL,
  `nameKey` VARCHAR(90) NOT NULL,
  `preset` VARCHAR(16) NULL,
  `widgets` JSON NOT NULL,
  `tabs` JSON NOT NULL,
  `position` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `DashboardView_userId_organizationId_nameKey_key`(`userId`, `organizationId`, `nameKey`),
  INDEX `DashboardView_userId_organizationId_position_idx`(`userId`, `organizationId`, `position`),
  INDEX `DashboardView_organizationId_idx`(`organizationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `DashboardView` ADD CONSTRAINT `DashboardView_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `DashboardView` ADD CONSTRAINT `DashboardView_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Última vista abierta. NULL = ninguna guardada todavía.
ALTER TABLE `DashboardPreference` ADD COLUMN `activeViewId` VARCHAR(191) NULL;
