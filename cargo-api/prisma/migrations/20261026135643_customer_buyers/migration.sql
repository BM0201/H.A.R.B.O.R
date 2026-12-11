-- CreateTable
CREATE TABLE "CustomerBuyer" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "idNumber" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerBuyer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomerBuyer_customerId_idx" ON "CustomerBuyer"("customerId");

-- AddForeignKey
ALTER TABLE "CustomerBuyer" ADD CONSTRAINT "CustomerBuyer_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
