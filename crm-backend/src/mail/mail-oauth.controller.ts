import { Controller, Post, Get, Delete, Body, Param, UseGuards, Request, Query } from '@nestjs/common';
import { MailOAuthService } from './mail-oauth.service';
import { AuthGuard } from '../auth/auth.guard';
import { ConnectGmailDto } from './dto/connect-gmail.dto';

@UseGuards(AuthGuard)
@Controller('mail')
export class MailOAuthController {
  constructor(private readonly mailOAuthService: MailOAuthService) {}

  @Get('connect/google/url')
  getGmailAuthUrl(@Request() req) {
    return this.mailOAuthService.getGmailAuthUrl(req.user.id);
  }

  @Post('connect/google')
  async connectGmail(@Request() req, @Body() body: ConnectGmailDto) {
    return this.mailOAuthService.connectGmail(req.user.id, body.code);
  }

  @Get('providers')
  async getProviders(@Request() req) {
    return this.mailOAuthService.getUserMailProviders(req.user.id);
  }

  @Delete('providers/:credentialId')
  async disconnectProvider(@Request() req, @Param('credentialId') credentialId: string) {
    return this.mailOAuthService.disconnectMail(req.user.id, credentialId);
  }
}
