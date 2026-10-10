import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LiveKitService } from './livekit.service';
import { LiveKitController } from './livekit.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
    imports: [ConfigModule, PrismaModule, AuthModule],
    controllers: [LiveKitController],
    providers: [LiveKitService],
    exports: [LiveKitService],
})
export class LiveKitModule { }
