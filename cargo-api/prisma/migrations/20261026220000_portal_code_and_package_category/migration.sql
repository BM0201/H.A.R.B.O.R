-- CreateEnum
CREATE TYPE "PackageCategory" AS ENUM ('CLOTHING', 'SHOES', 'ELECTRONICS', 'TOYS', 'PARTS', 'COSMETICS', 'SUPPLEMENTS', 'HOME', 'BOOKS', 'OTHER');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "portalCodeHash" TEXT,
ADD COLUMN     "portalCodeSetAt" TIMESTAMP(3),
ADD COLUMN     "portalFailedAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "portalLockedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "category" "PackageCategory";

