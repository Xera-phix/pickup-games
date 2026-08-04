import { render } from '@testing-library/react-native';

import { StateNotice } from './StateNotice';

describe('StateNotice', () => {
  it('announces urgent state changes as alerts', async () => {
    const screen = await render(
      <StateNotice
        accessibilityRole="alert"
        title="Session expired"
        body="Sign in again to continue."
        tone="error"
      />,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
  });
});