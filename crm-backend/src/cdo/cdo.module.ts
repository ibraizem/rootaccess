import { Module } from '@nestjs/common';
import { CdoService } from './cdo.service';
import { CdoController } from './cdo.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

import { NotificationsModule } from '../notifications/notifications.module';

@Module({
    imports: [PrismaModule, AuthModule, NotificationsModule],
    controllers: [CdoController],
    providers: [CdoService],
    exports: [CdoService],
})
export class CdoModule { }
