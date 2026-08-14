import AsyncStorage from '@react-native-async-storage/async-storage';

import { getSavedEventIds, toggleSavedEvent } from './storage';

describe('saved event storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('toggles saved events without duplicates', async () => {
    await expect(toggleSavedEvent('wingspan')).resolves.toEqual(['wingspan']);
    await expect(toggleSavedEvent('azul')).resolves.toEqual(['wingspan', 'azul']);
    await expect(toggleSavedEvent('wingspan')).resolves.toEqual(['azul']);
    await expect(getSavedEventIds()).resolves.toEqual(['azul']);
  });

  it('recovers from malformed persisted data', async () => {
    await AsyncStorage.setItem('@pickup-games/saved-event-ids', '{not-json');
    await expect(getSavedEventIds()).resolves.toEqual([]);
  });
});