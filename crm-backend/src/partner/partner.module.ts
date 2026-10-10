import { Module } from '@nestjs/common';
import { PartnerController } from './partner.controller';
import { PartnerService } from './partner.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { OcrModule } from '../ocr/ocr.module';
import { ArtisanDatabaseModule } from '../artisan-database/artisan-database.module';

@Module({
    imports: [PrismaModule, AuthModule, MailModule, OcrModule, ArtisanDatabaseModule],
    controllers: [PartnerController],
    providers: [PartnerService],
    exports: [PartnerService],
})
export class PartnerModule { }
