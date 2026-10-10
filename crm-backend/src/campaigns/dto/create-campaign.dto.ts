import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsEnum,
  IsObject,
} from "class-validator";
import { CampaignStatus, CampaignType } from "@prisma/client";

export class CreateCampaignDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;

  @IsEnum(CampaignStatus)
  @IsOptional()
  status?: CampaignStatus;

  @IsEnum(CampaignType)
  @IsOptional()
  type?: CampaignType;

  @IsObject()
  @IsOptional()
  segmentationRules?: any;

  @IsObject()
  @IsOptional()
  scheduleConfig?: any;

  @IsString()
  @IsOptional()
  orderId?: string;

  @IsString()
  @IsOptional()
  cdoId?: string;

  @IsString()
  @IsOptional()
  processId?: string;

  @IsString()
  @IsOptional()
  workspaceId?: string;

  @IsObject()
  @IsOptional()
  columnMapping?: any;
}