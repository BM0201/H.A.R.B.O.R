-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('PICKUP', 'HOME_DELIVERY');

-- DropForeignKey
ALTER TABLE "CustomerBuyer" DROP CONSTRAINT "CustomerBuyer_customerId_fkey";

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "deliveryAddress" TEXT,
ADD COLUMN     "deliveryMode" "DeliveryMode" NOT NULL DEFAULT 'PICKUP';

-- DropTable
DROP TABLE "CustomerBuyer";

