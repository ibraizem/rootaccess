import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { MagikaService } from '../lib/magika.service';
import { ResultUnitService } from './result-unit.service';
import { ResultUnitController } from './result-unit.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SlaMonitorService } from './sla-monitor.service';
import { AuthModule } from '../auth/auth.module';
import { ResultUnitOrchestratorService } from './result-unit-orchestrator.service';
import { ReportingService } from './reporting.service';
import { EventsModule } from '../events/events.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
    imports: [
        ConfigModule,
        PrismaModule,
        AuthModule,
        EventsModule,
        NotificationsModule,
        MulterModule.register({
            storage: diskStorage({
                destination: (req, file, cb) => {
                    const uploadPath = path.join(process.cwd(), 'uploads', 'documents');
                    // Ensure directory exists
                    if (!fs.existsSync(uploadPath)) {
                        fs.mkdirSync(uploadPath, { recursive: true });
                    }
                    cb(null, uploadPath);
                },
                filename: (req, file, cb) => {
                    // Generate unique filename: timestamp_originalname
                    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
                    const ext = path.extname(file.originalname);
                    cb(null, `${uniqueSuffix}${ext}`);
                },
            }),
            limits: {
                fileSize: 10 * 1024 * 1024, // 10MB max
            },
            fileFilter: (req, file, cb) => {
                // Accept common document types
                const allowedTypes = [
                    'application/pdf',
                    'image/jpeg',
                    'image/png',
                    'image/gif',
                    'image/webp',
                    'application/msword',
                    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'application/vnd.ms-excel',
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                ];
                if (allowedTypes.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new Error('Type de fichier non autorisé'), false);
                }
            },
        }),
    ],
    controllers: [ResultUnitController],
    providers: [ResultUnitService, SlaMonitorService, ResultUnitOrchestratorService, ReportingService, MagikaService],
    exports: [ResultUnitService, ResultUnitOrchestratorService, ReportingService, MagikaService],
})
export class ResultUnitModule { }
