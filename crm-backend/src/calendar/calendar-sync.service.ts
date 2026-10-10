import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { google } from 'googleapis';
import { ConfidentialClientApplication } from '@azure/msal-node';
import ICAL from 'ical.js';
import { addMinutes, isAfter, isBefore, isEqual, parseISO } from 'date-fns';
import { randomBytes } from 'crypto';

export interface CalendarEvent {
  id: string;
  summary: string;
  startTime: Date;
  endTime: Date;
  description?: string;
  location?: string;
  provider: 'google' | 'outlook' | 'ical';
}

export interface CalendarProvider {
  getEvents(startDate: Date, endDate: Date): Promise<CalendarEvent[]>;
  isConnected(): Promise<boolean>;
  refreshToken?(): Promise<void>;
}

@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  // Google Calendar connection methods
  async connectGoogleCalendar(userId: string, code: string) {
    const oauth2Client = new google.auth.OAuth2(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
      this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
      this.configService.get<string>('GOOGLE_REDIRECT_URI'),
    );

    const { tokens } = await oauth2Client.getToken(code);
    
    // Get user info from Google
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();

    await this.prisma.calendarCredential.upsert({
      where: {
        userId_provider: {
          userId,
          provider: 'google',
        },
      },
      update: {
        accessToken: tokens.access_token!,
        refreshToken: tokens.refresh_token!,
        email: data.email!,
        name: data.name || data.email!,
      },
      create: {
        userId,
        provider: 'google',
        accessToken: tokens.access_token!,
        refreshToken: tokens.refresh_token!,
        email: data.email!,
        name: data.name || data.email!,
      },
    });

    return { success: true, message: 'Google Calendar connected successfully' };
  }

  // Outlook Calendar connection methods
  async connectOutlookCalendar(userId: string, code: string) {
    const msalConfig = {
      auth: {
        clientId: this.configService.get<string>('OUTLOOK_CLIENT_ID'),
        authority: 'https://login.microsoftonline.com/common',
        clientSecret: this.configService.get<string>('OUTLOOK_CLIENT_SECRET'),
      },
    };

    const cca = new ConfidentialClientApplication(msalConfig);
    
    // Exchange code for token
    const tokenResponse = await cca.acquireTokenByCode({
      code,
      scopes: ['https://graph.microsoft.com/.default'],
      redirectUri: this.configService.get<string>('OUTLOOK_REDIRECT_URI'),
    });

    // Get user info from Microsoft Graph
    const response = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: {
        Authorization: `Bearer ${tokenResponse.accessToken}`,
      },
    });
    const userData = await response.json();

    await this.prisma.calendarCredential.upsert({
      where: {
        userId_provider: {
          userId,
          provider: 'outlook',
        },
      },
      update: {
        accessToken: tokenResponse.accessToken,
        refreshToken: tokenResponse.account?.homeAccountId || '', // Use homeAccountId as fallback
        email: userData.mail || userData.userPrincipalName,
        name: userData.displayName || userData.userPrincipalName,
      },
      create: {
        userId,
        provider: 'outlook',
        accessToken: tokenResponse.accessToken,
        refreshToken: tokenResponse.account?.homeAccountId || '', // Use homeAccountId as fallback
        email: userData.mail || userData.userPrincipalName,
        name: userData.displayName || userData.userPrincipalName,
      },
    });

    return { success: true, message: 'Outlook Calendar connected successfully' };
  }

  // iCal subscription methods
  async connectiCalCalendar(userId: string, url: string, name: string) {
    await this.prisma.calendarCredential.create({
      data: {
        userId,
        provider: 'ical',
        icalUrl: url,
        name,
        email: '',
        accessToken: '',
        refreshToken: '',
      },
    });

    return { success: true, message: 'iCal subscription created successfully' };
  }

  // Get user calendar providers
  async getUserCalendarProviders(userId: string) {
    return this.prisma.calendarCredential.findMany({
      where: { userId },
      select: {
        id: true,
        provider: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });
  }

  // Disconnect calendar
  async disconnectCalendar(userId: string, providerId: string) {
    await this.prisma.calendarCredential.deleteMany({
      where: {
        id: providerId,
        userId,
      },
    });

    return { success: true, message: 'Calendar disconnected successfully' };
  }

  // Get synced events
  async getSyncedEvents(userId: string, startDate: Date, endDate: Date) {
    return this.prisma.calendarEvent.findMany({
      where: {
        userId: userId,
        startTime: { gte: startDate },
        endTime: { lte: endDate },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  // Google Calendar Provider
  async createGoogleProvider(userId: string): Promise<CalendarProvider> {
    const credentials = await this.prisma.calendarCredential.findFirst({
      where: { userId, provider: 'google' },
    });

    if (!credentials) {
      throw new Error('Google Calendar credentials not found');
    }

    const oauth2Client = new google.auth.OAuth2(
      this.configService.get<string>('GOOGLE_CLIENT_ID'),
      this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
      this.configService.get<string>('GOOGLE_REDIRECT_URI'),
    );

    oauth2Client.setCredentials({
      access_token: credentials.accessToken,
      refresh_token: credentials.refreshToken,
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    return {
      async getEvents(startDate: Date, endDate: Date): Promise<CalendarEvent[]> {
        try {
          const response = await calendar.events.list({
            calendarId: 'primary',
            timeMin: startDate.toISOString(),
            timeMax: endDate.toISOString(),
            singleEvents: true,
            orderBy: 'startTime',
          });

          return response.data.items?.map(event => ({
            id: event.id!,
            summary: event.summary || 'No title',
            startTime: new Date(event.start?.dateTime || event.start?.date!),
            endTime: new Date(event.end?.dateTime || event.end?.date!),
            description: event.description,
            location: event.location,
            provider: 'google' as const,
          })) || [];
        } catch (error) {
          this.logger.error('Failed to fetch Google Calendar events', error);
          return [];
        }
      },

      async isConnected(): Promise<boolean> {
        try {
          const response = await calendar.calendarList.list({ maxResults: 1 });
          return !!response.data.items;
        } catch {
          return false;
        }
      },

      async refreshToken(): Promise<void> {
        try {
          const { credentials } = await oauth2Client.refreshAccessToken();
          // Update using userId and provider since we don't have the credential ID
          await this.prisma.calendarCredential.update({
            where: {
              userId_provider: {
                userId,
                provider: 'google',
              },
            },
            data: {
              accessToken: credentials.access_token,
              refresh_token: credentials.refresh_token,
            },
          });
        } catch (error) {
          this.logger.error('Failed to refresh Google Calendar token', error);
          throw error;
        }
      },
    };
  }

  // Outlook Calendar Provider
  async createOutlookProvider(userId: string): Promise<CalendarProvider> {
    const credentials = await this.prisma.calendarCredential.findFirst({
      where: { userId, provider: 'outlook' },
    });

    if (!credentials) {
      throw new Error('Outlook Calendar credentials not found');
    }

    const msalConfig = {
      auth: {
        clientId: this.configService.get<string>('OUTLOOK_CLIENT_ID'),
        authority: 'https://login.microsoftonline.com/common',
        clientSecret: this.configService.get<string>('OUTLOOK_CLIENT_SECRET'),
      },
    };

    const cca = new ConfidentialClientApplication(msalConfig);

    return {
      async getEvents(startDate: Date, endDate: Date): Promise<CalendarEvent[]> {
        try {
          const tokenResponse = await cca.acquireTokenByClientCredential({
            scopes: ['https://graph.microsoft.com/.default'],
          });

          const response = await fetch(
            `https://graph.microsoft.com/v1.0/me/calendar/calendarView?startDateTime=${startDate.toISOString()}&endDateTime=${endDate.toISOString()}`,
            {
              headers: {
                Authorization: `Bearer ${tokenResponse.accessToken}`,
              },
            },
          );

          const data = await response.json();

          return data.value?.map((event: any) => ({
            id: event.id,
            summary: event.subject || 'No title',
            startTime: new Date(event.start?.dateTime || event.start?.date),
            endTime: new Date(event.end?.dateTime || event.end?.date),
            description: event.bodyPreview,
            location: event.location?.displayName,
            provider: 'outlook' as const,
          })) || [];
        } catch (error) {
          this.logger.error('Failed to fetch Outlook Calendar events', error);
          return [];
        }
      },

      async isConnected(): Promise<boolean> {
        try {
          const tokenResponse = await cca.acquireTokenByClientCredential({
            scopes: ['https://graph.microsoft.com/.default'],
          });
          return !!tokenResponse.accessToken;
        } catch {
          return false;
        }
      },
    };
  }

  // iCal Provider (read-only from public URLs)
  createiCalProvider(icalUrl: string): CalendarProvider {
    return {
      async getEvents(startDate: Date, endDate: Date): Promise<CalendarEvent[]> {
        try {
          const response = await fetch(icalUrl);
          const icalData = await response.text();
          const jcalData = ICAL.parse(icalData);
          const comp = new ICAL.Component(jcalData);
          const vevents = comp.getAllSubcomponents('vevent');

          return vevents.map(vevent => {
            const event = new ICAL.Event(vevent);
            return {
              id: event.uid || Math.random().toString(),
              summary: event.summary || 'No title',
              startTime: event.startDate.toJSDate(),
              endTime: event.endDate.toJSDate(),
              description: event.description,
              location: event.location,
              provider: 'ical' as const,
            };
          }).filter(event => 
            isAfter(event.startTime, startDate) && isBefore(event.endTime, endDate)
          );
        } catch (error) {
          this.logger.error('Failed to fetch iCal events', error);
          return [];
        }
      },

      async isConnected(): Promise<boolean> {
        try {
          const response = await fetch(icalUrl, { method: 'HEAD' });
          return response.ok;
        } catch {
          return false;
        }
      },
    };
  }

  // Main sync method
  async syncUserCalendars(userId: string, startDate: Date, endDate: Date): Promise<CalendarEvent[]> {
    const allEvents: CalendarEvent[] = [];
    const credentials = await this.prisma.calendarCredential.findMany({
      where: { userId },
    });

    for (const credential of credentials) {
      try {
        let provider: CalendarProvider;

        switch (credential.provider) {
          case 'google':
            provider = await this.createGoogleProvider(userId);
            break;
          case 'outlook':
            provider = await this.createOutlookProvider(userId);
            break;
          case 'ical':
            provider = this.createiCalProvider(credential.icalUrl!);
            break;
          default:
            continue;
        }

        const isConnected = await provider.isConnected();
        if (!isConnected) {
          this.logger.warn(`Calendar provider ${credential.provider} not connected for user ${userId}`);
          continue;
        }

        const events = await provider.getEvents(startDate, endDate);
        allEvents.push(...events);

        // Store events in database for conflict detection
        await this.storeCalendarEvents(userId, events);
      } catch (error) {
        this.logger.error(`Failed to sync ${credential.provider} calendar for user ${userId}`, error);
      }
    }

    return allEvents;
  }

  private async storeCalendarEvents(userId: string, events: CalendarEvent[]): Promise<void> {
    await this.prisma.calendarEvent.deleteMany({
      where: {
        userId: userId,
        provider: { in: events.map(e => e.provider) },
        startTime: { gte: new Date() },
      },
    });

    for (const event of events) {
      await this.prisma.calendarEvent.create({
        data: {
          id: event.id,
          userId: userId,
          provider: event.provider,
          summary: event.summary,
          startTime: event.startTime,
          endTime: event.endTime,
          description: event.description,
          location: event.location,
        },
      });
    }
  }

  // Check for conflicts with external calendar events
  async checkConflicts(userId: string, startTime: Date, endTime: Date): Promise<boolean> {
    const conflicts = await this.prisma.calendarEvent.findMany({
      where: {
        userId: userId,
        OR: [
          {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        ],
      },
    });

    return conflicts.length > 0;
  }

  // Get available slots considering external calendars
  async getAvailableSlotsWithSync(
    userId: string,
    date: Date,
    durationMin: number,
  ): Promise<Date[]> {
    // First sync external calendars
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    await this.syncUserCalendars(userId, startOfDay, endOfDay);

    // Get existing appointments
    const appointments = await this.prisma.appointment.findMany({
      where: {
        agentId: userId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        startTime: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { startTime: 'asc' },
    });

    // Get external calendar events
    const externalEvents = await this.prisma.calendarEvent.findMany({
      where: {
        userId: userId,
        startTime: { gte: startOfDay, lte: endOfDay },
      },
    });

    // Merge all busy times
    const busyTimes = [
      ...appointments.map(apt => ({ start: apt.startTime, end: apt.endTime })),
      ...externalEvents.map(evt => ({ start: evt.startTime, end: evt.endTime })),
    ].sort((a, b) => a.start.getTime() - b.start.getTime());

    // Generate available slots (9-18 default)
    const availableSlots: Date[] = [];
    const businessStart = new Date(date);
    businessStart.setHours(9, 0, 0, 0);
    const businessEnd = new Date(date);
    businessEnd.setHours(18, 0, 0, 0);

    let currentSlot = new Date(businessStart);
    const slotEnd = addMinutes(currentSlot, durationMin);

    while (isBefore(slotEnd, businessEnd) || isEqual(slotEnd, businessEnd)) {
      const isConflicting = busyTimes.some(busy => {
        return (
          (isAfter(slotEnd, busy.start) && isBefore(currentSlot, busy.end)) ||
          isEqual(currentSlot, busy.start)
        );
      });

      if (!isConflicting) {
        availableSlots.push(new Date(currentSlot));
      }
      currentSlot = addMinutes(currentSlot, 30); // 30min steps
    }

    return availableSlots;
  }

  // ========== Outlook Config ==========

  async getOutlookConfig(workspaceId: string) {
    return this.prisma.outlookConfig.findUnique({
      where: { workspaceId },
    });
  }

  async upsertOutlookConfig(workspaceId: string, data: any) {
    return this.prisma.outlookConfig.upsert({
      where: { workspaceId },
      update: {
        clientId: data.clientId,
        clientSecret: data.clientSecret,
        tenantId: data.tenantId,
        isActive: data.isActive,
      },
      create: {
        workspaceId,
        clientId: data.clientId,
        clientSecret: data.clientSecret,
        tenantId: data.tenantId,
        isActive: data.isActive,
      },
    });
  }

  async getOutlookAuthUrl(workspaceId: string) {
    const config = await this.getOutlookConfig(workspaceId);
    
    const clientId = config?.clientId || this.configService.get<string>('OUTLOOK_CLIENT_ID');
    const tenantId = config?.tenantId || 'common';
    const redirectUri = this.configService.get<string>('OUTLOOK_REDIRECT_URI');

    const params = new URLSearchParams({
      client_id: clientId!,
      response_type: 'code',
      redirect_uri: redirectUri!,
      response_mode: 'query',
      scope: 'offline_access User.Read Calendars.Read Calendars.ReadWrite',
      state: workspaceId,
    });

    return { url: `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?${params.toString()}` };
  }
}
