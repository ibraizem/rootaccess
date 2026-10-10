import React from 'react';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <MantineProvider
      theme={{
        fontFamily: 'Inter, system-ui, sans-serif',
        primaryColor: 'blue',
      }}
      withNormalizeCSS={false}
      withGlobalStyles={false}
    >
      <Notifications position="top-right" />
      <DndProvider backend={HTML5Backend}>
        {children}
      </DndProvider>
    </MantineProvider>
  );
};

export default SocialProvider;
