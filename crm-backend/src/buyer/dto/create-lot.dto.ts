import { IsOptional, IsString, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CatalogQueryDto } from './catalog-query.dto';

export class CreateLotDto {
  @IsString()
  label: string;

  @ValidateNested()
  @Type(() => CatalogQueryDto)
  criteria: CatalogQueryDto;

  @IsOptional()
  @IsString({ each: true })
  artisanIds?: string[];

  @IsNumber()
  unitPrice: number;
}
