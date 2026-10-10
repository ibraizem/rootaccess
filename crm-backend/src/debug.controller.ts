import { Controller, Get, UseGuards } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { AuthGuard } from "./auth/auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { Roles } from "./auth/roles.decorator";

@Injectable()
export class DebugService {
  constructor() {
    this.prisma = new PrismaClient();
  }

  private prisma: PrismaClient;

  async getUsers() {
    return this.prisma.user.findMany();
  }

  async getAccounts() {
    return this.prisma.account.findMany();
  }

  async getSessions() {
    return this.prisma.session.findMany();
  }
}

@Controller("debug")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class DebugController {
  constructor(private debugService: DebugService) { }

  @Get("users")
  async getAllUsers() {
    return this.debugService.getUsers();
  }

  @Get("accounts")
  async getAllAccounts() {
    return this.debugService.getAccounts();
  }

  @Get("sessions")
  async getAllSessions() {
    return this.debugService.getSessions();
  }
}
