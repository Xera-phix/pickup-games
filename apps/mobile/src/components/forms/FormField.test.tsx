import { fireEvent, render } from '@testing-library/react-native';

import { FormField } from './FormField';

describe('FormField', () => {
  it('preserves input and exposes its recovery message', async () => {
    const onChangeText = jest.fn();
    const screen = await render(
      <FormField
        label="Game"
        value="Wing"
        onChangeText={onChangeText}
        error="Choose a game."
      />,
    );

    expect(screen.getByText('Choose a game.')).toBeTruthy();
    expect(screen.getByLabelText('Game').props.value).toBe('Wing');
    expect(screen.getByLabelText('Game').props.accessibilityHint).toBe('Choose a game.');

    await fireEvent.changeText(screen.getByLabelText('Game'), 'Wingspan');
    expect(onChangeText).toHaveBeenCalledWith('Wingspan');
  });
});