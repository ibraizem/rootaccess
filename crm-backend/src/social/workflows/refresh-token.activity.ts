import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { IntegrationService } from '../database/prisma/integrations/integration.service';
import { IntegrationManager } from '../providers/integration.manager';
import { RefreshIntegrationService } from '../providers/refresh.integration.service';

@Injectable()
@Activity({ name: 'refresh-token-activities' })
export class RefreshTokenActivity {
  constructor(
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager,
    private _refreshIntegrationService: RefreshIntegrationService,
  ) {}

  @ActivityMethod('fetchAndRefreshToken')
  async fetchAndRefreshToken(integrationId: string, orgId: string): Promise<void> {
    const integration = await this._integrationService.getIntegrationById(orgId, integrationId);
    if (!integration) return;

    const provider = this._integrationManager.getSocialIntegration(integration.providerIdentifier);
    if (!provider) return;

    await this._refreshIntegrationService.refresh(integration, 'temporal-refresh');
  }
}
