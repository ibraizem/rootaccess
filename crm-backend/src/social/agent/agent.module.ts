import { Global, Module } from '@nestjs/common';
import { AgentGraphService } from '../agent/agent.graph.service';
import { AgentGraphInsertService } from '../agent/agent.graph.insert.service';
import { RaApiModule } from '../../ra-api/ra-api.module';

@Global()
@Module({
  imports: [RaApiModule],
  providers: [AgentGraphService, AgentGraphInsertService],
  get exports() {
    return this.providers;
  },
})
export class AgentModule {}
