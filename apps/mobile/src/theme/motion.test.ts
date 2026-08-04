import { getMotionDuration, getStackTransitionOptions, loadingDurations, motionDurations } from './motion';

describe('motion contract', () => {
  it('keeps feedback faster than navigation and every transition under 250 ms', () => {
    expect(motionDurations.pressIn).toBe(90);
    expect(motionDurations.pressOut).toBe(160);
    expect(motionDurations.tab).toBe(190);
    expect(motionDurations.screen).toBe(220);
    expect(Math.max(...Object.values(motionDurations))).toBeLessThanOrEqual(250);
  });

  it('uses a relaxed loading rhythm without changing interaction timing', () => {
    expect(loadingDurations).toEqual({ pulse: 1400, spinner: 1100, reveal: 240 });
  });

  it('removes timing when reduced motion is active', () => {
    expect(getMotionDuration(true, motionDurations.screen)).toBe(0);
    expect(getMotionDuration(false, motionDurations.screen)).toBe(220);
  });

  it('uses spatial stack transitions unless reduced motion is active', () => {
    expect(getStackTransitionOptions(false, 'push')).toEqual({
      animation: 'slide_from_right',
      animationDuration: 220,
    });
    expect(getStackTransitionOptions(false, 'modal')).toEqual({
      animation: 'slide_from_bottom',
      animationDuration: 220,
    });
    expect(getStackTransitionOptions(true, 'push')).toEqual({
      animation: 'none',
      animationDuration: 0,
    });
  });
});