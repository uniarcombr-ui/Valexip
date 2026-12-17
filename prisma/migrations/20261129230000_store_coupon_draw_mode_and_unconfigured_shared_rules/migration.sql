CREATE TYPE "CouponDrawMode" AS ENUM ('INDIVIDUAL', 'SHARED');

ALTER TABLE "Store"
  ADD COLUMN "couponDrawMode" "CouponDrawMode" NOT NULL DEFAULT 'INDIVIDUAL';

-- A configuração global anterior era apenas um valor inicial fixo (100/1).
-- A fila compartilhada deve permanecer sem regra até o Administrador Geral configurá-la.
DELETE FROM "CouponDrawConfig" WHERE "id" = 'global';
