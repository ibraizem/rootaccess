import { IsOptional, IsString, IsBoolean, IsNumber, Min, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';

export class ArtisanDatabaseQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  metier?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  pageSize?: number;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isRge?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minRating?: number;

  @IsOptional()
  @IsString()
  complianceStatus?: string;
}

export class CreateArtisanDatabaseDto {
  company?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  siret?: string;
  siren?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  department?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  metiers?: string[];
  codeNafApe?: string;
  activite?: string;
  artisanStatus?: string;
  qualiteArtisanale?: string;
  isRge?: boolean;
  statutRge?: string;
  typeQualification?: string;
  noteGoogle?: string;
  nombreAvis?: string;
  lienGoogleMaps?: string;
  certifications?: any;
  conventionsCollectives?: string;
  source?: string;
}

export class UpdateArtisanDatabaseDto extends CreateArtisanDatabaseDto {
  complianceStatus?: string;
  identityVerified?: boolean;
}

export interface ArtisanDatabaseResult {
  items: ArtisanDatabaseItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ArtisanDatabaseItem {
  id: string;
  company: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  siret: string | null;
  address: string | null;
  city: string | null;
  department: string | null;
  region: string | null;
  metiers: string[];
  isRge: boolean;
  qualiteArtisanale: string | null;
  noteGoogle: string | null;
  nombreAvis: string | null;
  lienGoogleMaps: string | null;
  certifications: any;
  complianceStatus: string;
  identityVerified: boolean;
  kbisVerified: boolean;
  rcProVerified: boolean;
  decennaleVerified: boolean;
  urssafVerified: boolean;
  source: string | null;
  createdAt: Date;
}
