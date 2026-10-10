'use client';

import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { Checkbox } from '../../lib/social/form/checkbox';
import { Input } from '../../lib/social/form/input';
import { useT } from '../../lib/social/translation/get.transation.service.client';
import { useSettings } from '../launches/helpers/use.values';
import { LinkedinDto } from 'dtos/posts/providers-settings/linkedin.dto';
import { LinkedinPreview } from '../new-launch/providers/linkedin/linkedin.preview';

const LinkedInSettings = () => {
  const t = useT();
  const { watch, register, formState, control } = useSettings();
  const isCarousel = watch('post_as_images_carousel');

  return (
    <div className="mb-[20px]">
      <Checkbox
        variant="hollow"
        label={t('post_as_images_carousel', 'Post as images carousel')}
        {...register('post_as_images_carousel', {
          value: false,
        })}
      />
      {isCarousel && (
        <div className="mt-[10px]">
          <Input
            label={t('carousel_name', 'Carousel slide name')}
            placeholder="slides"
            {...register('carousel_name')}
          />
        </div>
      )}
    </div>
  );
};
export default withProvider<LinkedinDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: LinkedInSettings,
  CustomPreviewComponent: LinkedinPreview,
  dto: LinkedinDto,
  maximumCharacters: 3000,
});
