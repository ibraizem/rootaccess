-- Migration: add BuyerLot model + BuyerLotPaymentStatus enum
-- Idempotent: safe to re-run

DO $$ BEGIN
  CREATE TYPE "BuyerLotPaymentStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "BuyerLot" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "criteria" JSONB NOT NULL,
  "artisanIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "artisanCount" INTEGER NOT NULL DEFAULT 0,
  "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "priceTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "paymentStatus" "BuyerLotPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "stripeCheckoutSessionId" TEXT,
  "exportPath" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BuyerLot_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BuyerLot_workspaceId_idx" ON "BuyerLot"("workspaceId");
CREATE INDEX IF NOT EXISTS "BuyerLot_paymentStatus_idx" ON "BuyerLot"("paymentStatus");
