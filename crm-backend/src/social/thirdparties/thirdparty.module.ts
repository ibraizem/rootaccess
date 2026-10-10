import { Global, Module } from '@nestjs/common';
import { HeygenProvider } from '../thirdparties/heygen/heygen.provider';
import { ReelFarmProvider } from '../thirdparties/reelfarm/reelfarm.provider';
import { ThirdPartyManager } from '../thirdparties/thirdparty.manager';

@Global()
@Module({
  providers: [HeygenProvider, ReelFarmProvider, ThirdPartyManager],
  get exports() {
    return this.providers;
  },
})
export class ThirdPartyModule {}
