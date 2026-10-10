import { IsString, IsNotEmpty, IsDate, IsNumber, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSubcontractingContractDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsNotEmpty()
    clientWorkspaceId: string;

    @IsDate()
    @Type(() => Date)
    startDate: Date;

    @IsDate()
    @Type(() => Date)
    endDate: Date;

    @IsNumber()
    @IsOptional()
    userQuota?: number;

    @IsNumber()
    @IsOptional()
    pricePerUR?: number;
}
