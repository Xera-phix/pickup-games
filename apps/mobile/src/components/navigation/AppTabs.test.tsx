import { getTabTransitionOptions } from './AppTabs';

describe('AppTabs motion', () => {
  it('shifts between tabs quickly and disables movement for reduced motion', () => {
    expect(getTabTransitionOptions(false)).toMatchObject({
      animation: 'shift',
      transitionSpec: {
        animation: 'timing',
        config: { duration: 190 },
      },
    });
    expect(getTabTransitionOptions(true)).toEqual({ animation: 'none' });
  });
});