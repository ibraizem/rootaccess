import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Notification, PushSubscription } from '@prisma/client';
import * as webpush from 'web-push';
import { ConfigService } from '@nestjs/config';
import { MailService } from '../mail/mail.service';

@Injectable()
export class NotificationsService implements OnModuleInit {
    constructor(
        private prisma: PrismaService,
        private configService: ConfigService,
        private mailService: MailService,
    ) { }

    async notifyUser(
        userId: string,
        event: 'newLeads' | 'campEnd' | 'teamAct' | 'weeklyRep',
        payload: { title: string, message: string, linkLabel?: string, linkUrl?: string }
    ) {
        // 1. Get user settings
        let settings = await this.prisma.notificationSettings.findUnique({
            where: { userId },
        });

        // Default settings if not exist
        if (!settings) {
            settings = await this.prisma.notificationSettings.create({
                data: { userId },
            });
        }

        // 2. Always create In-App Notification
        await this.create({
            userId,
            title: payload.title,
            message: payload.message,
            link: payload.linkUrl,
            type: 'info'
        });

        // 3. Check for Email preference
        const emailKey = `${event}Email` as keyof typeof settings;
        if (settings[emailKey] === true) {
            const user = await this.prisma.user.findUnique({ where: { id: userId } });
            if (user?.email) {
                this.mailService.sendNotification(
                    user.email,
                    payload.title,
                    payload.message,
                    payload.linkLabel,
                    payload.linkUrl
                ).catch(err => console.error('Error sending notification email:', err));
            }
        }

        // 4. Check for Push preference
        const pushKey = `${event}Push` as keyof typeof settings;
        if (settings[pushKey] === true) {
            this.sendPushNotification(userId, {
                title: payload.title,
                message: payload.message,
                link: payload.linkUrl
            }).catch(err => console.error('Error sending push notification:', err));
        }
    }

    onModuleInit() {
        const publicKey = this.configService.get<string>('VAPID_PUBLIC_KEY');
        const privateKey = this.configService.get<string>('VAPID_PRIVATE_KEY');
        const mailto = this.configService.get<string>('VAPID_MAILTO');

        if (publicKey && privateKey) {
            webpush.setVapidDetails(mailto || 'mailto:admin@devlink.com', publicKey, privateKey);
        }
    }

    async create(data: {
        userId: string;
        title: string;
        message: string;
        type?: string;
        link?: string;
    }): Promise<Notification> {
        return this.prisma.notification.create({
            data,
        });
    }

    async subscribe(userId: string, subscription: any): Promise<PushSubscription> {
        return this.prisma.pushSubscription.upsert({
            where: { endpoint: subscription.endpoint },
            update: {
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                userId
            },
            create: {
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
                userId
            }
        });
    }

    async sendPushNotification(userId: string, payload: { title: string, message: string, link?: string }) {
        const subscriptions = await this.prisma.pushSubscription.findMany({
            where: { userId }
        });

        const pushPayload = JSON.stringify(payload);

        return Promise.all(subscriptions.map(sub => {
            const pushConfig = {
                endpoint: sub.endpoint,
                keys: {
                    p256dh: sub.p256dh,
                    auth: sub.auth
                }
            };

            return webpush.sendNotification(pushConfig, pushPayload)
                .catch(error => {
                    console.error('Push notification failed:', error);
                    if (error.statusCode === 410 || error.statusCode === 404) {
                        // Remove expired subscription
                        return this.prisma.pushSubscription.delete({ where: { id: sub.id } });
                    }
                });
        }));
    }

    async findAll(userId: string): Promise<Notification[]> {
        if (!userId) {
            return [];
        }

        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, workspaceId: true } });

        if (!user) {
            return [];
        }

        if (user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && user.workspaceId) {
            // Un Admin voit toutes les notifications non archivées de son workspace
            return this.prisma.notification.findMany({
                where: {
                    user: { workspaceId: user.workspaceId },
                    archived: false
                },
                orderBy: { createdAt: 'desc' },
            });
        }

        // Un utilisateur normal ne voit que les siennes non archivées
        return this.prisma.notification.findMany({
            where: { userId, archived: false },
            orderBy: { createdAt: 'desc' },
        });
    }

    async clearAll(userId: string): Promise<{ count: number }> {
        return this.prisma.notification.updateMany({
            where: { userId, archived: false },
            data: { archived: true, read: true },
        });
    }

    async remove(id: string, userId: string): Promise<Notification> {
        // Sécurité : on vérifie que la notification appartient bien à l'user (ou son workspace si admin)
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, workspaceId: true } });
        const notification = await this.prisma.notification.findUnique({ where: { id } });

        if (!notification) throw new Error('Notification introuvable');

        if (notification.userId !== userId) {
            const targetUser = await this.prisma.user.findUnique({ where: { id: notification.userId }, select: { workspaceId: true } });
            const isAdminOfWorkspace = (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && user?.workspaceId === targetUser?.workspaceId;

            if (!isAdminOfWorkspace) {
                throw new Error('Permission insuffisante pour archiver cette notification');
            }
        }

        return this.prisma.notification.update({
            where: { id },
            data: { archived: true, read: true },
        });
    }

    async findUnread(userId: string): Promise<Notification[]> {
        return this.prisma.notification.findMany({
            where: { userId, read: false, archived: false },
            orderBy: { createdAt: 'desc' },
        });
    }

    async markAsRead(id: string): Promise<Notification> {
        return this.prisma.notification.update({
            where: { id },
            data: { read: true },
        });
    }

    async markAllAsRead(userId: string): Promise<{ count: number }> {
        return this.prisma.notification.updateMany({
            where: { userId, read: false },
            data: { read: true },
        });
    }
}
