import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import RootLayout from '@/app/_layout';

jest.mock('@/global.css', () => ({}));

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));

jest.mock('expo-splash-screen', () => ({
  hide: jest.fn(),
  preventAutoHideAsync: jest.fn(),
  setOptions: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const safeArea = jest.requireActual('react-native-safe-area-context') as typeof import('react-native-safe-area-context');
  return {
    ...safeArea,
    SafeAreaProvider: ({ children }: { children: ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

jest.mock('expo-router/head', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');

  return {
    __esModule: true,
    default: ({ children }: { children: ReactNode }) => {
      const title = React.Children.toArray(children)
        .map((child) => React.isValidElement<{ children?: ReactNode }>(child) ? child.props.children : '')
        .join('');
      return React.createElement(Text, { testID: 'document-title' }, title);
    },
  };
});

jest.mock('@/config/runtime', () => {
  const runtime = jest.requireActual('@/config/runtime') as typeof import('@/config/runtime');
  return {
    ...runtime,
    getBundledRuntimeConfig: () => {
      throw new runtime.RuntimeConfigError('Production mode requires EXPO_PUBLIC_API_URL.');
    },
  };
});

describe('RootLayout metadata', () => {
  it('sets the document title when runtime configuration fails closed', async () => {
    const screen = await render(<RootLayout />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByTestId('document-title').props.children).toBe('Pickup Games');
  });
});