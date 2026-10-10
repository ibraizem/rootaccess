import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { CalendarSyncService } from './calendar-sync.service';
import { AuthGuard } from '../auth/auth.guard';

@UseGuards(AuthGuard)
@Controller('calendar-sync')
export class CalendarSyncController {
  constructor(private readonly calendarSyncService: CalendarSyncService) {}

  @Post('connect/google')
  async connectGoogle(@Request() req, @Body() body: { code: string }) {
    return this.calendarSyncService.connectGoogleCalendar(req.user.id, body.code);
  }

  @Post('connect/outlook')
  async connectOutlook(@Request() req, @Body() body: { code: string }) {
    return this.calendarSyncService.connectOutlookCalendar(req.user.id, body.code);
  }

  @Post('connect/ical')
  async connectiCal(@Request() req, @Body() body: { url: string; name: string }) {
    return this.calendarSyncService.connectiCalCalendar(req.user.id, body.url, body.name);
  }

  @Get('providers')
  async getProviders(@Request() req) {
    return this.calendarSyncService.getUserCalendarProviders(req.user.id);
  }

  @Delete('providers/:providerId')
  async disconnectProvider(@Request() req, @Param('providerId') providerId: string) {
    return this.calendarSyncService.disconnectCalendar(req.user.id, providerId);
  }

  @Post('sync')
  async syncCalendars(
    @Request() req,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    return this.calendarSyncService.syncUserCalendars(req.user.id, start, end);
  }

  @Get('available-slots')
  async getAvailableSlots(
    @Request() req,
    @Query('date') date: string,
    @Query('durationMin') durationMin: number = 30,
  ) {
    const targetDate = new Date(date);
    return this.calendarSyncService.getAvailableSlotsWithSync(
      req.user.id,
      targetDate,
      durationMin,
    );
  }

  @Get('conflicts')
  async checkConflicts(
    @Request() req,
    @Query('startTime') startTime: string,
    @Query('endTime') endTime: string,
  ) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const hasConflicts = await this.calendarSyncService.checkConflicts(req.user.id, start, end);
    return { hasConflicts };
  }

  @Get('events')
  async getEvents(
    @Request() req,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    return this.calendarSyncService.getSyncedEvents(req.user.id, start, end);
  }

  // ========== Outlook Config ==========

  @Get('settings/outlook-config')
  async getOutlookConfig(@Request() req) {
    return this.calendarSyncService.getOutlookConfig(req.user.workspaceId);
  }

  @Post('settings/outlook-config')
  async upsertOutlookConfig(@Request() req, @Body() body: any) {
    return this.calendarSyncService.upsertOutlookConfig(req.user.workspaceId, body);
  }

  @Get('connect/outlook/url')
  async getOutlookAuthUrl(@Request() req) {
    return this.calendarSyncService.getOutlookAuthUrl(req.user.workspaceId);
  }
}
