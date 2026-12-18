-- Agente del equipo con el que se habla en cada chat (Sunny, Luna…). NULL = asistente general.
ALTER TABLE `AiConversation` ADD COLUMN `agentId` VARCHAR(20) NULL;
