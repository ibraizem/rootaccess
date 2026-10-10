import { Module } from '@nestjs/common';
import { DriveOAuthService } from './drive-oauth.service';
import { DriveOAuthController } from './drive-oauth.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [DriveOAuthController],
  providers: [DriveOAuthService],
  exports: [DriveOAuthService],
})
export class DriveModule {}
