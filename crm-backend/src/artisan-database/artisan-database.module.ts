import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ArtisanDatabaseService } from './artisan-database.service';
import { ArtisanDatabaseController } from './artisan-database.controller';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ArtisanDatabaseController],
  providers: [ArtisanDatabaseService],
  exports: [ArtisanDatabaseService],
})
export class ArtisanDatabaseModule {}
