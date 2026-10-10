-- CreateTable
CREATE TABLE "TelephonyProvider" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "apiKey" TEXT,
    "apiSecret" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelephonyProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PappersConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PappersConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutlookConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT,
    "clientSecret" TEXT,
    "tenantId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutlookConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TelephonyProvider_workspaceId_provider_key" ON "TelephonyProvider"("workspaceId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "PappersConfig_workspaceId_key" ON "PappersConfig"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "OutlookConfig_workspaceId_key" ON "OutlookConfig"("workspaceId");

-- AddForeignKey
ALTER TABLE "TelephonyProvider" ADD CONSTRAINT "TelephonyProvider_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PappersConfig" ADD CONSTRAINT "PappersConfig_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutlookConfig" ADD CONSTRAINT "OutlookConfig_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
