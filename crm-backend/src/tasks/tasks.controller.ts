import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    Delete,
    UseGuards,
    Req,
    Query,
} from '@nestjs/common';
import { TasksService } from './tasks.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { TaskStatus, TaskType, UserRole } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';

@Controller('tasks')
@UseGuards(AuthGuard, RolesGuard)
export class TasksController {
    constructor(
        private readonly tasksService: TasksService,
        private readonly actionLog: ActionLogService,
    ) { }

    @Post()
    create(@Body() createTaskDto: {
        title: string;
        description?: string;
        type: TaskType;
        dueAt: string;
        leadId?: string;
        processId?: string;
    }, @Req() req: any) {
        return this.tasksService.create({
            ...createTaskDto,
            dueAt: new Date(createTaskDto.dueAt),
            userId: req.user.id,
        });
    }

    @Post('bulk')
    createBulk(@Body() createBulkTasksDto: {
        title: string;
        description?: string;
        type: TaskType;
        dueAt: string;
        leadIds: string[];
    }, @Req() req: any) {
        return this.tasksService.createBulk({
            ...createBulkTasksDto,
            dueAt: new Date(createBulkTasksDto.dueAt),
            userId: req.user.id,
        });
    }

    @Get()
    findAll(
        @Req() req: any,
        @Query('status') status?: TaskStatus,
        @Query('leadId') leadId?: string,
        @Query('processId') processId?: string,
        @Query('workspaceId') workspaceId?: string,
    ) {
        const user = req.user;
        const userRole = user?.role;
        // Sécurité V10 : Seul le SUPER_ADMIN peut filtrer par un workspaceId arbitraire via la query.
        const finalWorkspaceId = (userRole === 'SUPER_ADMIN')
            ? (workspaceId || 'all')
            : user?.workspaceId;

        return this.tasksService.findAll(user.id, {
            status,
            leadId,
            processId,
            workspaceId: finalWorkspaceId,
            userRole
        });
    }

    @Get('upcoming')
    getUpcoming(@Req() req: any, @Query('limit') limit?: string) {
        return this.tasksService.getUpcomingTasks(req.user.id, limit ? parseInt(limit, 10) : 5);
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.tasksService.findOne(id);
    }

    @Get(':id/events')
    getEvents(@Param('id') id: string) {
        return this.tasksService.getEvents(id);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateTaskDto: any, @Req() req: any) {
        if (updateTaskDto.dueAt) {
            updateTaskDto.dueAt = new Date(updateTaskDto.dueAt);
        }

        const result = await this.tasksService.update(id, updateTaskDto);

        // Log status changes
        if (updateTaskDto.status) {
            await this.actionLog.log(
                req.user.id,
                'TASK_STATUS_CHANGE',
                id,
                'Task',
                { newStatus: updateTaskDto.status }
            );
        }

        return result;
    }

    /**
     * Admin-only endpoint for validating a task/UR
     */
    @Patch(':id/validate')
    @Roles("ADMIN", "VALIDATOR")
    async validate(@Param('id') id: string, @Req() req: any) {
        const result = await this.tasksService.update(id, { status: TaskStatus.VALIDATED });

        await this.actionLog.log(
            req.user.id,
            'TASK_VALIDATED',
            id,
            'Task',
            { validatedBy: req.user.email }
        );

        return result;
    }

    /**
     * Admin-only endpoint for rejecting a task/UR
     */
    @Patch(':id/reject')
    @Roles("ADMIN", "VALIDATOR")
    async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
        const result = await this.tasksService.update(id, { status: TaskStatus.REJECTED });

        await this.actionLog.log(
            req.user.id,
            'TASK_REJECTED',
            id,
            'Task',
            { rejectedBy: req.user.email, reason: body.reason }
        );

        return result;
    }

    @Delete(':id')
    @Roles("SUPER_ADMIN")
    remove(@Param('id') id: string) {
        return this.tasksService.remove(id);
    }
}
