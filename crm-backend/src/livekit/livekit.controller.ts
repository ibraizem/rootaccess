import { Controller, Post, Body, Get, Query, UseGuards, Req, Headers, UnauthorizedException } from '@nestjs/common';
import { LiveKitService } from './livekit.service';
import { WebhookReceiver } from 'livekit-server-sdk';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../auth/auth.guard';

@Controller('livekit')
export class LiveKitController {
    private webhookReceiver: WebhookReceiver;

    constructor(
        private readonly livekitService: LiveKitService,
        private configService: ConfigService
    ) {
        const apiKey = this.configService.get<string>('LIVEKIT_API_KEY', 'devkey');
        const apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET', 'secret');
        this.webhookReceiver = new WebhookReceiver(apiKey, apiSecret);
    }

    @Get('token')
    @UseGuards(AuthGuard)
    async getToken(
        @Query('room') room: string,
        @Req() req: any,
    ) {
        const user = req.user;
        const token = await this.livekitService.createToken(room, user.name || user.email, user.id);
        return { token };
    }

    @Post('webhook')
    async handleWebhook(
        @Body() body: any,
        @Headers('Authorization') authHeader: string
    ) {
        if (!authHeader) {
            console.warn('Missing Authorization header in LiveKit webhook');
        }

        try {
            const event = await this.webhookReceiver.receive(body, authHeader);
            await this.livekitService.handleWebhook(event);
            return { status: 'ok' };
        } catch (error) {
            console.error('Error verifying webhook signature', error);
            throw new UnauthorizedException('Invalid Webhook Signature');
        }
    }
}
