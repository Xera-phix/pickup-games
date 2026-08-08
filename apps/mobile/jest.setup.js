jest.mock('react-native-reanimated', () => {
  const { Image, Text, View } = require('react-native');

  const identityAnimation = {
    duration() {
      return this;
    },
    easing() {
      return this;
    },
    reduceMotion() {
      return this;
    },
    withCallback() {
      return this;
    },
  };

  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Component) => Component,
      Image,
      Text,
      View,
    },
    cancelAnimation: () => {},
    Easing: {
      bezier: () => (value) => value,
      inOut: (easing) => easing,
      linear: (value) => value,
      quad: (value) => value,
    },
    FadeIn: identityAnimation,
    Keyframe: class {
      duration() {
        return this;
      }

      withCallback() {
        return this;
      }
    },
    ReduceMotion: { Never: 'never', System: 'system' },
    useAnimatedStyle: (updater) => updater(),
    useReducedMotion: () => false,
    useSharedValue: (value) => ({ value }),
    withRepeat: (value) => value,
    withTiming: (value) => value,
  };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-image', () => ({
  Image: require('react-native').Image,
}));