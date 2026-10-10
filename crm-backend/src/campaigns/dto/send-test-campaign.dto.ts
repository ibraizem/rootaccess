import { IsEmail, IsNotEmpty } from "class-validator";

export class SendTestCampaignDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
