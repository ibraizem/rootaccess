import { Module } from '@nestjs/common';
import { SubcontractingController } from './subcontracting.controller';
import { SubcontractingService } from './subcontracting.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
    imports: [PrismaModule, AuthModule, NotificationsModule],
    controllers: [SubcontractingController],
    providers: [SubcontractingService],
    exports: [SubcontractingService],
})
export class SubcontractingModule { }
