import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { GetOrgFromRequest } from '../user/org.from.request';
import { SocialOrganization } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { SetsService } from '../database/prisma/sets/sets.service';
import {
  UpdateSetsDto,
  SetsDto,
} from '../dtos/sets/sets.dto';

@ApiTags('Set')
@Controller('/sets')
export class SetsController {
  constructor(private _setsService: SetsService) {}

  @Get('/')
  async getSets(@GetOrgFromRequest() org: SocialOrganization) {
    return this._setsService.getSets(org.id);
  }

  @Post('/')
  async createASet(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: SetsDto
  ) {
    return this._setsService.createSet(org.id, body);
  }

  @Put('/')
  async updateSet(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: UpdateSetsDto
  ) {
    return this._setsService.createSet(org.id, body);
  }

  @Delete('/:id')
  async deleteSet(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param('id') id: string
  ) {
    return this._setsService.deleteSet(org.id, id);
  }
} 