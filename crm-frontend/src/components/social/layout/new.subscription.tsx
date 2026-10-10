import { useSearchParams } from 'react-router-dom';
import { FC, useEffect } from 'react';
import { useFireEvents } from '../../lib/social/utils/use.fire.events';
export const NewSubscription: FC = () => {
  const query = useSearchParams();
  const fireEvents = useFireEvents();
  useEffect(() => {
    const check = query.get('check');
    if (check) {
      fireEvents('purchase');
    }
  }, [query]);
  return null;
};
