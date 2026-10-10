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
} from "@nestjs/common";
import { ViewsService } from "./views.service";
import { AuthGuard } from "../auth/auth.guard";
import { Prisma } from "@prisma/client";
import {
  IsString,
  IsBoolean,
  IsJSON,
  IsNotEmpty,
  IsOptional,
} from "class-validator";

class CreateViewDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsJSON()
  @IsNotEmpty()
  configuration: string;

  @IsBoolean()
  @IsOptional()
  isPublic?: boolean;
}

class UpdateViewDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @IsJSON()
  @IsNotEmpty()
  @IsOptional()
  configuration?: string;

  @IsBoolean()
  @IsOptional()
  isPublic?: boolean;
}

@UseGuards(AuthGuard)
@Controller("views")
export class ViewsController {
  constructor(private readonly viewsService: ViewsService) { }

  @Post()
  create(@Body() createViewDto: CreateViewDto, @Req() req) {
    const userId = req.user.id;
    const data: Prisma.ViewUncheckedCreateInput = {
      name: createViewDto.name,
      configuration: JSON.parse(createViewDto.configuration),
      isPublic: createViewDto.isPublic,
      userId: userId,
    };
    return this.viewsService.create(data);
  }

  @Get()
  findAll(@Req() req) {
    const userId = req.user.id;
    return this.viewsService.findAllForUser(userId);
  }

  @Get(":id")
  findOne(@Param("id") id: string, @Req() req) {
    const userId = req.user.id;
    return this.viewsService.findOne(id, userId);
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() updateViewDto: UpdateViewDto,
    @Req() req,
  ) {
    const userId = req.user.id;
    const data: Prisma.ViewUpdateInput = {};
    if (updateViewDto.name) data.name = updateViewDto.name;
    if (updateViewDto.configuration)
      data.configuration = JSON.parse(updateViewDto.configuration);
    if (updateViewDto.isPublic !== undefined)
      data.isPublic = updateViewDto.isPublic;

    return this.viewsService.update(id, data, userId);
  }

  @Delete(":id")
  remove(@Param("id") id: string, @Req() req) {
    const userId = req.user.id;
    return this.viewsService.remove(id, userId);
  }
}
