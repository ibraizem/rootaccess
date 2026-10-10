'use client';

import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { FC } from 'react';
import { MeweDto } from 'dtos/posts/providers-settings/mewe.dto';
import { MeweGroupSelect } from '../new-launch/providers/mewe/mewe.group.select';
import { useSettings } from '../launches/helpers/use.values';
import { Select } from '../../lib/social/form/select';
import { useWatch } from 'react-hook-form';

const MeweComponent: FC = () => {
  const form = useSettings();
  const postType = useWatch({ control: form.control, name: 'postType' });

  return (
    <div>
      <Select
        label="Post To"
        {...form.register('postType')}
      >
        <option value="timeline">My Timeline</option>
        <option value="group">Group</option>
      </Select>
      {postType === 'group' && (
        <MeweGroupSelect {...form.register('group')} />
      )}
    </div>
  );
};

export default withProvider({
  postComment: PostComment.POST,
  comments: false,
  minimumCharacters: [],
  SettingsComponent: MeweComponent,
  CustomPreviewComponent: undefined,
  dto: MeweDto,
  maximumCharacters: 63206,
});
