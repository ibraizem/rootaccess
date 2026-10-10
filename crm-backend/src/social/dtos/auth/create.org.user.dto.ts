import { IsString, MinLength, MaxLength, IsDefined, ValidateIf, IsEmail } from 'class-validator';
import { SocialProvider } from '@prisma/client';

export class CreateOrgUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  @IsDefined()
  @ValidateIf((o) => !o.providerToken)
  password!: string;

  @IsString()
  @IsDefined()
  provider!: SocialProvider;

  @IsString()
  @IsDefined()
  @ValidateIf((o) => !o.password)
  providerToken!: string;

  @IsEmail()
  @IsDefined()
  @ValidateIf((o) => !o.providerToken)
  email!: string;

  @IsString()
  @IsDefined()
  @MinLength(3)
  @MaxLength(128)
  company!: string;

  datafast_visitor_id?: string;
}
