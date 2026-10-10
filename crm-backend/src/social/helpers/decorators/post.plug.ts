import { SetMetadata } from '@nestjs/common';

export interface PostPlugMetadata {
  identifier: string;
  title: string;
  description?: string;
  pickIntegration?: string[];
  fields?: Array<{
    name: string;
    type: string;
    placeholder?: string;
    description?: string;
    validation?: RegExp;
    required?: boolean;
    options?: Array<{ label: string; value: string }>;
  }>;
}

export const PostPlug = (metadata: PostPlugMetadata) => SetMetadata('postPlug', metadata);
