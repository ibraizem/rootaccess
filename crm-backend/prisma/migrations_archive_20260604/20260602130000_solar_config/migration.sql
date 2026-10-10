-- SolarConfig : hypothèses solaires scopées workspace (1 ligne/workspace).
-- Idempotent (IF [NOT] EXISTS) pour pouvoir être ré-appliquée après un échec
-- partiel (cf. invariant migration ↔ runner).

-- CreateTable
CREATE TABLE IF NOT EXISTS "SolarConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "assumptions" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolarConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SolarConfig_workspaceId_key" ON "SolarConfig"("workspaceId");

-- AddForeignKey
ALTER TABLE "SolarConfig" DROP CONSTRAINT IF EXISTS "SolarConfig_workspaceId_fkey";
ALTER TABLE "SolarConfig" ADD CONSTRAINT "SolarConfig_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
