import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class WorkspaceInterceptor implements NestInterceptor {
  private readonly logger = new Logger(WorkspaceInterceptor.name);

  constructor(private readonly cls: ClsService) { }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();

    // 1. Extraire le workspaceId des headers (prioritaire pour l'admin)
    // ou de l'utilisateur authentifié (session)
    const headerWorkspaceId = request.headers['x-workspace-id'];
    const userWorkspaceId = request.user?.workspaceId;

    const workspaceId = headerWorkspaceId || userWorkspaceId;

    if (workspaceId) {
      this.cls.set('workspaceId', workspaceId);
      this.logger.debug(`Context initialized with workspaceId: ${workspaceId}`);
    }

    // On stocke aussi l'ID utilisateur pour l'audit si besoin
    if (request.user?.id) {
      this.cls.set('userId', request.user.id);
    }

    return next.handle();
  }
}
