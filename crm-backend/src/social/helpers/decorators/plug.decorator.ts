import { SetMetadata } from '@nestjs/common';

export interface PlugMetadata {
  identifier: string;
  title: string;
  description?: string;
  disabled?: boolean;
  runEveryMilliseconds?: number;
  totalRuns?: number;
  fields?: Array<{
    name: string;
    type: string;
    placeholder?: string;
    description?: string;
    validation?: RegExp;
    required?: boolean;
    deleteIfValue?: string;
    fields?: Array<Record<string, any>>;
  }>;
}

export const Plug = (metadata: PlugMetadata) => SetMetadata('plug', metadata);
