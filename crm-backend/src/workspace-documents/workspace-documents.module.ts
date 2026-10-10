import { Module } from '@nestjs/common';
import { WorkspaceDocumentsService } from './workspace-documents.service';
import { WorkspaceDocumentsController } from './workspace-documents.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [WorkspaceDocumentsController],
    providers: [WorkspaceDocumentsService],
    exports: [WorkspaceDocumentsService],
})
export class WorkspaceDocumentsModule { }
