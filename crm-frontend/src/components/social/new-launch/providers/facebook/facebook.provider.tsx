'use client';

import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { FacebookDto } from 'dtos/posts/providers-settings/facebook.dto';
import { Input } from '../../lib/social/form/input';
import { Select } from '../../lib/social/form/select';
import { useSettings } from '../launches/helpers/use.values';
import { FacebookPreview } from '../new-launch/providers/facebook/facebook.preview';
import { useT } from '../../lib/social/translation/get.transation.service.client';

const postType = [
  {
    value: 'post',
    label: 'Post',
  },
  {
    value: 'story',
    label: 'Story',
  },
];

export const FacebookSettings = () => {
  const t = useT();
  const { register, watch } = useSettings();
  const postCurrentType = watch('post_type');

  return (
    <>
      <Select
        label="Post Type"
        {...register('post_type', {
          value: 'post',
        })}
      >
        <option value="">{t('select_post_type', 'Select Post Type...')}</option>
        {postType.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>

      {postCurrentType !== 'story' && (
        <Input
          label={'Embedded URL (only for text Post)'}
          {...register('url')}
        />
      )}
    </>
  );
};

export default withProvider<FacebookDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: FacebookSettings,
  CustomPreviewComponent: FacebookPreview,
  dto: FacebookDto,
  maximumCharacters: 63206,
});
