'use client';

import '@neynar/react/dist/style.css';
import React, { FC, useMemo, useState, useCallback, useEffect } from 'react';
import { Web3ProviderInterface } from '../launches/web3/web3.provider.interface';
import { useVariables } from '../../lib/social/helpers/variable.context';
import { TopTitle } from '../launches/helpers/top.title.component';
import { useModals } from '../layout/new-modal';
import { LoadingComponent } from '../layout/loading';
import {
  NeynarAuthButton,
  NeynarContextProvider,
  Theme,
  useNeynarContext,
} from '@neynar/react';
import { INeynarAuthenticatedUser } from '@neynar/react/dist/types/common';
import { ButtonCaster } from '../auth/providers/farcaster.provider';
export const WrapcasterProvider: FC<Web3ProviderInterface> = (props) => {
  const [_, state] = props.nonce.split('||');
  const modal = useModals();
  const [hide, setHide] = useState(false);
  const auth = useCallback(
    (code: string) => {
      setHide(true);
      return props.onComplete(code, state);
    },
    [state]
  );
  return (
    <div className="justify-center items-center flex">
      {hide ? (
        <div className="justify-center items-center flex -mt-[90px]">
          <LoadingComponent width={100} height={100} />
        </div>
      ) : (
        <div className="justify-center items-center py-[20px] flex-col w-[500px]">
          <div>Click on the bottom below to start the process</div>
          <ButtonCaster login={auth} />
        </div>
      )}
    </div>
  );
};
