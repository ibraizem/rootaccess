import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { BillingListener } from './billing.listener';
import { ActionLogModule } from '../action-log/action-log.module';
import { ActionLogListener } from './action-log.listener';

@Module({
    imports: [BillingModule, ActionLogModule],
    providers: [BillingListener, ActionLogListener],
})
export class ListenersModule { }
