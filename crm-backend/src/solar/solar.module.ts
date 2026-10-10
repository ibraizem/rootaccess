import { Module } from "@nestjs/common";
import { SolarController } from "./solar.controller";
import { SolarService } from "./solar.service";
import { PrismaModule } from "../prisma/prisma.module";
import { RaApiModule } from "../ra-api/ra-api.module";
import { SettingsModule } from "../settings/settings.module";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [PrismaModule, RaApiModule, SettingsModule, AuthModule],
  controllers: [SolarController],
  providers: [SolarService],
  exports: [SolarService],
})
export class SolarModule {}
