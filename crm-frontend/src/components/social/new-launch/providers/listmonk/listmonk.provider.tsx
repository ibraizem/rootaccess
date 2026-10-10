'use client';

import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { ListmonkDto } from 'dtos/posts/providers-settings/listmonk.dto';
import { Input } from '../../lib/social/form/input';
import { useSettings } from '../launches/helpers/use.values';
import { SelectList } from '../new-launch/providers/listmonk/select.list';
import { SelectTemplates } from '../new-launch/providers/listmonk/select.templates';

const SettingsComponent = () => {
  const form = useSettings();

  return (
    <>
      <Input label="Subject" {...form.register('subject')} />
      <Input label="Preview" {...form.register('preview')} />
      <SelectList {...form.register('list')} />
      <SelectTemplates {...form.register('template')} />
    </>
  );
};

export default withProvider({
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: SettingsComponent,
  CustomPreviewComponent: undefined,
  dto: ListmonkDto,
  maximumCharacters: 300000,
});
