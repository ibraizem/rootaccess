import {
  Controller, Get, Post, Put, Delete,
  Body, Param, Query, UseGuards, Request,
} from '@nestjs/common';
import { ArtisanDatabaseService } from './artisan-database.service';
import {
  ArtisanDatabaseQueryDto,
  CreateArtisanDatabaseDto,
  UpdateArtisanDatabaseDto,
} from './dto/query.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('artisan-database')
@UseGuards(AuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class ArtisanDatabaseController {
  constructor(private readonly service: ArtisanDatabaseService) {}

  @Get()
  async search(@Query() query: ArtisanDatabaseQueryDto) {
    return this.service.search(query);
  }

  @Get('stats')
  async getStats() {
    return this.service.getStats();
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.service.findById(id);
  }

  @Post()
  async create(@Body() dto: CreateArtisanDatabaseDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateArtisanDatabaseDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Post('import')
  async importCsv(@Body() body: { rows: Record<string, string>[] }) {
    return this.service.importCsv(body.rows);
  }
}
