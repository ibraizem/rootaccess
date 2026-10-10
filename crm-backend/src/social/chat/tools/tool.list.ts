import { IntegrationValidationTool } from '../../chat/tools/integration.validation.tool';
import { IntegrationTriggerTool } from '../../chat/tools/integration.trigger.tool';
import { IntegrationSchedulePostTool } from './integration.schedule.post';
import { GenerateVideoOptionsTool } from '../../chat/tools/generate.video.options.tool';
import { VideoFunctionTool } from '../../chat/tools/video.function.tool';
import { GenerateVideoTool } from '../../chat/tools/generate.video.tool';
import { GenerateImageTool } from '../../chat/tools/generate.image.tool';
import { IntegrationListTool } from '../../chat/tools/integration.list.tool';
import { UploadFromUrlTool } from '../../chat/tools/upload.from.url.tool';

export const toolList = [
  IntegrationListTool,
  IntegrationValidationTool,
  IntegrationTriggerTool,
  IntegrationSchedulePostTool,
  GenerateVideoOptionsTool,
  VideoFunctionTool,
  GenerateVideoTool,
  GenerateImageTool,
  UploadFromUrlTool,
];
