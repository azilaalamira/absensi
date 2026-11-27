-- AlterTable
ALTER TABLE `Pengaturan` ADD COLUMN `lokasiWajib` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `perangkatTunggal` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `radiusMeter` INTEGER NOT NULL DEFAULT 150,
    ADD COLUMN `sekolahLat` DOUBLE NULL,
    ADD COLUMN `sekolahLng` DOUBLE NULL;

-- AlterTable
ALTER TABLE `Siswa` ADD COLUMN `perangkatDaftarPada` DATETIME(3) NULL,
    ADD COLUMN `perangkatId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Kehadiran` ADD COLUMN `jarakMeter` INTEGER NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Siswa_perangkatId_key` ON `Siswa`(`perangkatId`);