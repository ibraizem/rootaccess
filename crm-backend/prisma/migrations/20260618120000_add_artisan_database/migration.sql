-- CreateTable
CREATE TABLE "ArtisanDatabase" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    "company" TEXT,
    "contactName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "siret" TEXT,
    "siren" TEXT,
    "address" TEXT,
    "city" TEXT,
    "postalCode" TEXT,
    "department" TEXT,
    "region" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,

    "metiers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "codeNafApe" TEXT,
    "activite" TEXT,

    "artisanStatus" TEXT,
    "qualiteArtisanale" TEXT,
    "isRge" BOOLEAN NOT NULL DEFAULT false,
    "statutRge" TEXT,
    "typeQualification" TEXT,

    "noteGoogle" TEXT,
    "nombreAvis" TEXT,
    "lienGoogleMaps" TEXT,

    "certifications" JSONB,
    "conventionsCollectives" TEXT,

    "complianceStatus" "GlobalComplianceStatus" NOT NULL DEFAULT 'PENDING',
    "identityVerified" BOOLEAN NOT NULL DEFAULT false,
    "identityVerifiedAt" TIMESTAMP(3),
    "selfiePath" TEXT,

    "kbisPath" TEXT,
    "kbisVerified" BOOLEAN NOT NULL DEFAULT false,
    "kbisValidUntil" TIMESTAMP(3),
    "cinPath" TEXT,
    "cinVerified" BOOLEAN NOT NULL DEFAULT false,
    "diplomesPath" TEXT,
    "diplomesVerified" BOOLEAN NOT NULL DEFAULT false,
    "rcProPath" TEXT,
    "rcProVerified" BOOLEAN NOT NULL DEFAULT false,
    "rcProValidUntil" TIMESTAMP(3),
    "decennalePath" TEXT,
    "decennaleVerified" BOOLEAN NOT NULL DEFAULT false,
    "decennaleValidUntil" TIMESTAMP(3),
    "urssafPath" TEXT,
    "urssafVerified" BOOLEAN NOT NULL DEFAULT false,
    "urssafValidUntil" TIMESTAMP(3),
    "qualificationsPath" TEXT,
    "qualificationsVerified" BOOLEAN NOT NULL DEFAULT false,
    "labelPath" TEXT,
    "labelVerified" BOOLEAN NOT NULL DEFAULT false,

    "signatureData" TEXT,
    "signedAt" TIMESTAMP(3),

    "partnerUserId" TEXT,
    "source" TEXT,

    CONSTRAINT "ArtisanDatabase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArtisanDatabase_department_idx" ON "ArtisanDatabase"("department");
CREATE INDEX "ArtisanDatabase_region_idx" ON "ArtisanDatabase"("region");
CREATE INDEX "ArtisanDatabase_complianceStatus_idx" ON "ArtisanDatabase"("complianceStatus");
CREATE INDEX "ArtisanDatabase_partnerUserId_idx" ON "ArtisanDatabase"("partnerUserId");
CREATE INDEX "ArtisanDatabase_isRge_idx" ON "ArtisanDatabase"("isRge");
CREATE INDEX "ArtisanDatabase_siret_idx" ON "ArtisanDatabase"("siret");
CREATE INDEX "ArtisanDatabase_metiers_idx" ON "ArtisanDatabase" USING GIN ("metiers");
