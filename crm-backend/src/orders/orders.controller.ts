import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    Delete,
    UseGuards,
    Request,
    ForbiddenException,
    Req,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('orders')
@UseGuards(AuthGuard, RolesGuard)
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) { }

    @Post()
    @Roles('ADMIN', 'SUPER_ADMIN')
    async create(@Req() req: any, @Body() orderData: any) {
        const user = req.user;
        if (user.role === 'SUPER_ADMIN' && !orderData.workspaceId) {
            throw new BadRequestException("Sécurité V11 : Le Super Admin doit spécifier un workspaceId cible pour la commande.");
        }
        const workspaceId = (user.role === 'SUPER_ADMIN') ? orderData.workspaceId : user.workspaceId;
        return this.ordersService.create({ ...orderData, workspaceId });
    }

    @Get()
    findAll(@Request() req: any) {
        const user = req.user;
        const userRole = user?.role;
        // Sécurité V11 : Isolation totale par session.
        const workspaceId = user?.workspaceId;
        return this.ordersService.findAll(workspaceId, userRole);
    }

    @Get(':id')
    findOne(@Param('id') id: string, @Request() req: any) {
        const workspaceId = req.user?.workspaceId;
        return this.ordersService.findOne(id, workspaceId, req.user?.role);
    }

    @Patch(':id')
    @Roles('ADMIN', 'SUPER_ADMIN')
    async update(@Param('id') id: string, @Body() updateOrderDto: any, @Request() req: any) {
        const workspaceId = req.user.workspaceId;
        // Vérifier si l'admin opère sur son propre workspace
        const existing = await this.ordersService.findOne(id, workspaceId, req.user.role);
        if (!existing && req.user.role !== 'SUPER_ADMIN') {
            throw new ForbiddenException("Commande introuvable dans votre workspace.");
        }
        return this.ordersService.update(id, { ...updateOrderDto, workspaceId });
    }

    @Get(':id/ur-stats')
    getOrderURStats(@Param('id') id: string) {
        return this.ordersService.getOrderURStats(id);
    }

    @Delete(':id')
    @Roles('ADMIN', 'SUPER_ADMIN')
    remove(@Param('id') id: string, @Request() req: any) {
        const workspaceId = req.user?.workspaceId;
        return this.ordersService.remove(id, req.user?.role, workspaceId);
    }
}