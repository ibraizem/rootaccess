import { IsString, IsNotEmpty } from 'class-validator';

export class ConnectDriveDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}
