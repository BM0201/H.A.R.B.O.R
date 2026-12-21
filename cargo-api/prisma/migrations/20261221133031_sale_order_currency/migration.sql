-- AlterTable
ALTER TABLE "SaleOrder" ADD COLUMN     "currencyCode" "CurrencyCode" NOT NULL DEFAULT 'NIO';

-- Relleno de lo que ya existe: la verdad mas firme es la moneda con que se pago.
UPDATE "SaleOrder" o
SET "currencyCode" = p."currencyCode"
FROM "Payment" p
WHERE p."saleOrderId" = o.id AND p."status" = 'POSTED';

-- Sin pago que mande, el prefijo dice de donde viene: FLT- es flete y se cotiza en dolares.
UPDATE "SaleOrder"
SET "currencyCode" = 'USD'
WHERE "orderNumber" LIKE 'FLT-%'
  AND id NOT IN (SELECT "saleOrderId" FROM "Payment" WHERE "status" = 'POSTED' AND "saleOrderId" IS NOT NULL);
