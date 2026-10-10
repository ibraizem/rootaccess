import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { google } from 'googleapis';

@Injectable()
export class DriveOAuthService {
  private readonly logger = new Logger(DriveOAuthService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  private getOAuth2Client() {
    return new google.auth.OAuth2(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
      this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
      this.configService.get<string>('GOOGLE_REDIRECT_URI'),
    );
  }

  getDriveAuthUrl(userId: string): { url: string } {
    const oauth2Client = this.getOAuth2Client();

    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/drive.readonly',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ],
      state: `drive:${userId}`,
      prompt: 'consent',
    });

    return { url };
  }

  async connectDrive(userId: string, code: string) {
    const oauth2Client = this.getOAuth2Client();

    const { tokens } = await oauth2Client.getToken(code);

    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();

    const credential = await this.prisma.driveCredential.upsert({
      where: {
        userId_provider: {
          userId,
          provider: 'google_drive',
        },
      },
      update: {
        accessToken: tokens.access_token!,
        refreshToken: tokens.refresh_token,
        email: data.email!,
        name: data.name || data.email!,
        expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      },
      create: {
        userId,
        provider: 'google_drive',
        accessToken: tokens.access_token!,
        refreshToken: tokens.refresh_token,
        email: data.email!,
        name: data.name || data.email!,
        expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      },
    });

    this.logger.log(`Google Drive connected for user ${userId}: ${data.email}`);
    return { id: credential.id, provider: credential.provider, email: credential.email, name: credential.name };
  }

  async getUserDriveProviders(userId: string) {
    const credentials = await this.prisma.driveCredential.findMany({
      where: { userId },
      select: { id: true, provider: true, email: true, name: true, createdAt: true },
    });
    return credentials;
  }

  async disconnectDrive(userId: string, credentialId: string) {
    const credential = await this.prisma.driveCredential.findFirst({
      where: { id: credentialId, userId },
    });
    if (!credential) {
      throw new UnauthorizedException('Drive credential not found');
    }

    await this.prisma.driveCredential.delete({ where: { id: credentialId } });
    this.logger.log(`Drive credential ${credentialId} disconnected for user ${userId}`);
    return { success: true };
  }
}
