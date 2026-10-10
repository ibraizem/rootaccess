import { Controller, Post, Get, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { DriveOAuthService } from './drive-oauth.service';
import { AuthGuard } from '../auth/auth.guard';
import { ConnectDriveDto } from './dto/connect-drive.dto';

@UseGuards(AuthGuard)
@Controller('drive')
export class DriveOAuthController {
  constructor(private readonly driveOAuthService: DriveOAuthService) {}

  @Get('connect/google/url')
  getDriveAuthUrl(@Request() req) {
    return this.driveOAuthService.getDriveAuthUrl(req.user.id);
  }

  @Post('connect/google')
  async connectDrive(@Request() req, @Body() body: ConnectDriveDto) {
    return this.driveOAuthService.connectDrive(req.user.id, body.code);
  }

  @Get('providers')
  async getProviders(@Request() req) {
    return this.driveOAuthService.getUserDriveProviders(req.user.id);
  }

  @Delete('providers/:credentialId')
  async disconnectProvider(@Request() req, @Param('credentialId') credentialId: string) {
    return this.driveOAuthService.disconnectDrive(req.user.id, credentialId);
  }
}
