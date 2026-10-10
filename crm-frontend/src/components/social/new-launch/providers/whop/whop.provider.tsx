'use client';

import {
  PostComment,
  withProvider,
} from '../new-launch/providers/high.order.provider';
import { WhopDto } from 'dtos/posts/providers-settings/whop.dto';
import { Input } from '../../lib/social/form/input';
import { useSettings } from '../launches/helpers/use.values';
import { WhopCompanySelect } from '../new-launch/providers/whop/whop.company.select';
import { WhopExperienceSelect } from '../new-launch/providers/whop/whop.experience.select';
import { FC, useState } from 'react';

const WhopSettings: FC = () => {
  const form = useSettings();
  const [selectedCompany, setSelectedCompany] = useState<string | undefined>(
    form.getValues().company
  );
  const companyRegister = form.register('company');
  const onCompanyChange = (event: {
    target: { value: string; name: string };
  }) => {
    setSelectedCompany(event.target.value);
    companyRegister.onChange(event);
  };

  return (
    <div>
      <WhopCompanySelect {...companyRegister} onChange={onCompanyChange} />
      <WhopExperienceSelect
        {...form.register('experience')}
        companyId={selectedCompany}
      />
      <Input label="Title (optional)" {...form.register('title')} />
    </div>
  );
};

export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: WhopSettings,
  CustomPreviewComponent: undefined,
  dto: WhopDto,
  maximumCharacters: 50000,
});
