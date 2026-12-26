-- Empresa escrita a mano en un contacto, sin crear una ficha en Empresas. Aditivo y nulo por defecto.
ALTER TABLE `Contact` ADD COLUMN `companyName` VARCHAR(191) NULL;
