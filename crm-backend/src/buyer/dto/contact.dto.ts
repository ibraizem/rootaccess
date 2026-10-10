import { IsOptional, IsString } from 'class-validator';

export class ContactDto {
  @IsString()
  name: string;

  @IsString()
  company: string;

  @IsString()
  email: string;

  @IsOptional()
  @IsString()
  segment?: string;

  @IsOptional()
  @IsString()
  message?: string;
}
