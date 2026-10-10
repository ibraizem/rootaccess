import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BuyerCatalogService } from './buyer-catalog.service';
import { CatalogQueryDto } from './dto/catalog-query.dto';

@Controller('buyer/catalog')
@UseGuards(AuthGuard, RolesGuard)
@Roles('BUYER')
export class BuyerCatalogController {
  constructor(private readonly catalog: BuyerCatalogService) {}

  @Get()
  async search(@Query() q: CatalogQueryDto) {
    return this.catalog.search({
      search: q.search,
      metier: q.metier,
      department: q.department,
      page: q.page ? Number(q.page) : undefined,
      pageSize: q.pageSize ? Number(q.pageSize) : undefined,
    });
  }
}
