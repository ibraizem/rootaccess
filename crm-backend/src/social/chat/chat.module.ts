import { Global, Module } from '@nestjs/common';
import { LoadToolsService } from '../chat/load.tools.service';
import { MastraService } from '../chat/mastra.service';
import { toolList } from '../chat/tools/tool.list';

@Global()
@Module({
  providers: [MastraService, LoadToolsService, ...toolList],
  get exports() {
    return this.providers;
  },
})
export class ChatModule {}
