import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { MotionPressable } from './MotionPressable';

describe('MotionPressable', () => {
  it('preserves accessible press behavior while adding feedback', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <MotionPressable accessibilityRole="button" accessibilityLabel="Open game" onPress={onPress}>
        <Text>Open</Text>
      </MotionPressable>,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Open game' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('forwards press lifecycle callbacks', async () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const screen = await render(
      <MotionPressable accessibilityRole="button" onPressIn={onPressIn} onPressOut={onPressOut}>
        <Text>Open</Text>
      </MotionPressable>,
    );
    const button = screen.getByRole('button');

    await fireEvent(button, 'pressIn');
    await fireEvent(button, 'pressOut');

    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });

  it('suppresses press behavior when disabled', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <MotionPressable accessibilityRole="button" disabled onPress={onPress}>
        <Text>Unavailable</Text>
      </MotionPressable>,
    );

    await fireEvent.press(screen.getByRole('button'));

    expect(onPress).not.toHaveBeenCalled();
  });
});