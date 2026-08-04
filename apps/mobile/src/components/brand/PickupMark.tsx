import { StyleSheet, View } from 'react-native';

import { colors, radii } from '@/theme/tokens';

type PickupMarkProps = {
  size?: number;
};

export function PickupMark({ size = 34 }: PickupMarkProps) {
  const tileSize = (size - 4) / 2;

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.mark, { width: size, height: size }]}>
      <View style={[styles.tile, styles.yellow, { width: tileSize, height: tileSize }]} />
      <View style={[styles.tile, styles.coral, { width: tileSize, height: tileSize }]} />
      <View style={[styles.tile, styles.teal, { width: tileSize, height: tileSize }]} />
      <View style={[styles.tile, styles.green, { width: tileSize, height: tileSize }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, transform: [{ rotate: '-4deg' }] },
  tile: { borderRadius: radii.small },
  yellow: { backgroundColor: colors.yellow },
  coral: { backgroundColor: colors.coral },
  teal: { backgroundColor: colors.teal },
  green: { backgroundColor: colors.green },
});