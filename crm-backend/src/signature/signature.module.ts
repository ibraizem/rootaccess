import { Module } from '@nestjs/common';
import { SignatureController } from './signature.controller';
import { SignatureService } from './signature.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ResultUnitModule } from '../result-unit/result-unit.module';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

@Module({
    imports: [PrismaModule, AuthModule, ResultUnitModule, HttpModule, ConfigModule],
    controllers: [SignatureController],
    providers: [SignatureService],
    exports: [SignatureService],
})
export class SignatureModule { }
