import { Controller, Get, Post, Body, Param, Put, Delete, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { SubcontractingService } from './subcontracting.service';
import { CreateSubcontractingContractDto } from './dto/create-contract.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('subcontracting')
@UseGuards(AuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class SubcontractingController {
    constructor(private readonly subcontractingService: SubcontractingService) { }

    @Post('contracts')
    createContract(@Body() dto: CreateSubcontractingContractDto) {
        return this.subcontractingService.createContract(dto);
    }

    @Get('contracts')
    getContracts() {
        return this.subcontractingService.getContracts();
    }

    @Put('contracts/:id/status')
    updateStatus(@Param('id') id: string, @Body('status') status: string) {
        return this.subcontractingService.updateContractStatus(id, status);
    }

    @Delete('contracts/:id')
    deleteContract(@Param('id') id: string) {
        return this.subcontractingService.deleteContract(id);
    }

    @Post('contracts/:contractId/assign/:userId')
    async assignUser(
        @Param('contractId') contractId: string,
        @Param('userId') userId: string,
        @Body('expiresAt') expiresAt: string,
        @Req() req: any
    ) {
        const expiresDate = new Date(expiresAt);
        return this.subcontractingService.assignUserToContract(
            contractId,
            userId,
            expiresDate,
            req.user.id
        );
    }

    @Delete('assignments/:id')
    removeAssignment(@Param('id') id: string) {
        return this.subcontractingService.removeAssignment(id);
    }
}
