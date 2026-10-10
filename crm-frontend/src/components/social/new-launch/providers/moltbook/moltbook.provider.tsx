'use client';

import { FC } from 'react';
import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { MoltbookDto } from 'dtos/posts/providers-settings/moltbook.dto';
import { useSettings } from '../launches/helpers/use.values';
import { Input } from '../../lib/social/form/input';
import { useT } from '../../lib/social/translation/get.transation.service.client';

const MoltbookSettings: FC = () => {
  const form = useSettings();
  const t = useT();

  return (
    <div>
      <Input
        label={t('submolt', 'Submolt')}
        placeholder="general"
        {...form.register('submolt')}
      />
    </div>
  );
};

export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: MoltbookSettings,
  CustomPreviewComponent: undefined,
  dto: MoltbookDto,
  maximumCharacters: 300,
});
