import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    Req,
    BadRequestException,
} from '@nestjs/common';
import { BlueprintService } from './blueprint.service';
import { AuthGuard } from '../auth/auth.guard';
import {
    createBlueprintSchema,
    updateBlueprintSchema,
    cloneBlueprintSchema,
    CreateBlueprintDto,
    UpdateBlueprintDto,
} from './dto/blueprint.dto';
import type { Request } from 'express';

interface AuthenticatedRequest extends Request {
    user: {
        id: string;
        email: string;
        role: string;
        workspaceId: string;
    };
}

@Controller('blueprints')
@UseGuards(AuthGuard)
export class BlueprintController {
    constructor(private readonly blueprintService: BlueprintService) { }

    /**
     * GET /api/blueprints
     * List all blueprints (optionally filter by public/author)
     */
    @Get()
    async findAll(
        @Query('mine') mine?: string,
        @Req() req?: AuthenticatedRequest,
    ) {
        const options: { authorId?: string; workspaceId?: string; requestingUserId?: string } = {
            workspaceId: req?.user?.workspaceId,
            requestingUserId: req?.user?.id,
        };

        if (mine === 'true' && req?.user?.id) {
            options.authorId = req.user.id;
        }

        return this.blueprintService.findAll(options);
    }

    /**
     * GET /api/blueprints/:id
     * Get a single blueprint by ID
     */
    @Get(':id')
    async findOne(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
        return this.blueprintService.findOne(id, req.user.workspaceId);
    }

    /**
     * POST /api/blueprints
     * Create a new blueprint
     */
    @Post()
    async create(@Body() body: unknown, @Req() req: AuthenticatedRequest) {
        const result = createBlueprintSchema.safeParse(body);
        if (!result.success) {
            throw new BadRequestException({
                message: 'Validation failed',
                errors: result.error.flatten(),
            });
        }

        return this.blueprintService.create(req.user.id, result.data);
    }

    /**
     * PUT /api/blueprints/:id
     * Update an existing blueprint
     */
    @Put(':id')
    async update(@Param('id') id: string, @Body() body: unknown, @Req() req: AuthenticatedRequest) {
        const result = updateBlueprintSchema.safeParse(body);
        if (!result.success) {
            throw new BadRequestException({
                message: 'Validation failed',
                errors: result.error.flatten(),
            });
        }

        return this.blueprintService.update(id, req.user.id, req.user.workspaceId, result.data);
    }

    /**
     * DELETE /api/blueprints/:id
     * Delete a blueprint
     */
    @Delete(':id')
    async remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
        return this.blueprintService.remove(id, req.user.id, req.user.workspaceId);
    }

    /**
     * POST /api/blueprints/:id/clone
     * Clone an existing blueprint
     */
    @Post(':id/clone')
    async clone(
        @Param('id') id: string,
        @Body() body: unknown,
        @Req() req: AuthenticatedRequest,
    ) {
        const result = cloneBlueprintSchema.safeParse(body);
        if (!result.success) {
            throw new BadRequestException({
                message: 'Validation failed',
                errors: result.error.flatten(),
            });
        }

        return this.blueprintService.clone(id, req.user.id, req.user.workspaceId, result.data.newName);
    }
}
