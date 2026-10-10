import { Module } from '@nestjs/common';
import { OcrService } from './ocr.service';
import { RaApiModule } from '../ra-api/ra-api.module';

@Module({
  imports: [RaApiModule],
  providers: [OcrService],
  exports: [OcrService],
})
export class OcrModule {}
