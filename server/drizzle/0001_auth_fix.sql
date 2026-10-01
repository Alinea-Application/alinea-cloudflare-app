ALTER TABLE `session` ADD COLUMN `token` text NOT NULL DEFAULT '';
ALTER TABLE `session` ADD COLUMN `createdAt` integer NOT NULL DEFAULT 0;
ALTER TABLE `session` ADD COLUMN `updatedAt` integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);

ALTER TABLE `account` ADD COLUMN `accessTokenExpiresAt` integer;
ALTER TABLE `account` ADD COLUMN `refreshTokenExpiresAt` integer;
ALTER TABLE `account` ADD COLUMN `scope` text;
ALTER TABLE `account` ADD COLUMN `createdAt` integer NOT NULL DEFAULT 0;
ALTER TABLE `account` ADD COLUMN `updatedAt` integer NOT NULL DEFAULT 0;

ALTER TABLE `verification` ADD COLUMN `createdAt` integer;
ALTER TABLE `verification` ADD COLUMN `updatedAt` integer;
