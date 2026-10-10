import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { BuyerAuthService } from './buyer-auth.service';

@Controller('buyer')
export class BuyerAuthController {
  constructor(private readonly auth: BuyerAuthService) {}

  @Post('signup')
  async signup(@Body() body: { email: string; password: string; company: string; name?: string }) {
    if (!body.email || !body.password || !body.company) {
      throw new BadRequestException('email, password et company requis');
    }
    return this.auth.signup(body);
  }
}
