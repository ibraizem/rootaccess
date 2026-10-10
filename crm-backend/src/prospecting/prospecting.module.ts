import { Module, forwardRef } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ProspectingService } from './prospecting.service';
import { ProspectingController } from './prospecting.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RaApiModule } from '../ra-api/ra-api.module';
import { LeadsModule } from '../leads/leads.module';

@Module({
  imports: [
    HttpModule,
    PrismaModule,
    AuthModule,
    RaApiModule,
    forwardRef(() => LeadsModule),
  ],
  controllers: [ProspectingController],
  providers: [ProspectingService],
  exports: [ProspectingService],
})
export class ProspectingModule {}
