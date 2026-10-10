import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { AutopostService } from '../database/prisma/autopost/autopost.service';

@Injectable()
@Activity({ name: 'autopost-activities' })
export class AutopostActivity {
  constructor(private _autopostService: AutopostService) {}

  @ActivityMethod('runAutopost')
  async runAutopost(id: string): Promise<void> {
    await this._autopostService.startAutopost(id);
  }
}
