-- AlterTable
ALTER TABLE `Pengaturan` ADD COLUMN `lampiranIzinWajib` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `batasHariMundur` INTEGER NOT NULL DEFAULT 7,
    ADD COLUMN `zonaWaktu` VARCHAR(191) NOT NULL DEFAULT 'Asia/Jakarta';
