import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { ConfigModule } from "@nestjs/config";
import { authProvider } from "./auth.provider";
import { PrismaModule } from "../prisma/prisma.module";

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [AuthController],
  providers: [authProvider],
  exports: [authProvider],
})
export class AuthModule {}
