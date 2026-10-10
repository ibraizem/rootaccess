'use client';

import { FC, useEffect } from 'react';
import { useRouter } from 'react-router-dom';
export const Redirect: FC<{
  url: string;
  delay: number;
}> = (props) => {
  const { url, delay } = props;
  const router = useRouter();
  useEffect(() => {
    setTimeout(() => {
      router.push(url);
    }, delay);
  }, []);
  return null;
};
