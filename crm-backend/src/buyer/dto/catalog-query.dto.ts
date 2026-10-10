import { IsOptional, IsString, IsBoolean, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CatalogQueryDto {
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
}

export interface CatalogArtisan {
  id: string;
  company: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  department: string | null;
  metiers: string[];
  isRge: boolean;
  noteGoogle: string | null;
  nombreAvis: string | null;
  lienGoogleMaps: string | null;
  certifications: any;
  qualiteArtisanale: string | null;
  categorieEntreprise: string | null;
}

export interface CatalogResult {
  items: CatalogArtisan[];
  total: number;
  page: number;
  pageSize: number;
}
