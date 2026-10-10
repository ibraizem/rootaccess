'use client';

import { FC } from 'react';
import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { Input } from '../../lib/social/form/input';
import { useSettings } from '../launches/helpers/use.values';
import { WordpressPostType } from '../new-launch/providers/wordpress/wordpress.post.type';
import { MediaComponent } from '../media/media.component';
import { WordpressDto } from 'dtos/posts/providers-settings/wordpress.dto';

const WordpressSettings: FC = () => {
  const form = useSettings();
  return (
    <>
      <Input label="Title" {...form.register('title')} />
      <WordpressPostType {...form.register('type')} />
      <MediaComponent
        label="Cover picture"
        description="Add a cover picture"
        {...form.register('main_image')}
      />
    </>
  );
};
export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: WordpressSettings,
  CustomPreviewComponent: undefined, // WordpressPreview,
  dto: WordpressDto,
  maximumCharacters: 100000,
});
