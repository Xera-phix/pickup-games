import { Image } from 'expo-image';
import { MapPin, ShieldCheck } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { MotionPressable } from '@/components/ui/MotionPressable';
import { formatEventWindow } from '@/domain/events';
import type { GameEvent } from '@/domain/models';
import { getEventArtwork } from '@/fixtures/artwork';
import { colors, fonts, radii, shadows, spacing } from '@/theme/tokens';

type EventCardProps = {
  event: GameEvent;
  now?: Date;
  onPress: () => void;
};

export function EventCard({ event, now, onPress }: EventCardProps) {
  const [startLabel, endLabel] = formatEventWindow(event, now).split(' · ');
  const openSeats = Math.max(0, event.capacity - event.confirmedCount);
  const seatLabel = openSeats === 0 ? 'Waitlist' : `${openSeats} ${openSeats === 1 ? 'seat' : 'seats'}`;

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`View ${event.title}`}
      onPress={onPress}
      pressedOpacity={0.92}
      pressedScale={0.99}
      style={styles.card}
    >
      <View style={styles.artworkWrap}>
        <Image
          source={getEventArtwork(event.imageKey)}
          contentFit="cover"
          loading="eager"
          transition={160}
          style={styles.artwork}
          accessibilityLabel={`${event.game} board game table`}
        />
        <View style={styles.distanceBadge}>
          <MapPin size={11} color={colors.ink} strokeWidth={2.4} />
          <Text style={styles.distanceText}>{event.distanceKm.toFixed(1)} km</Text>
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.metaRow}>
          <View style={styles.timeGroup}>
            <Text style={styles.startTime}>{startLabel}</Text>
            <Text style={styles.endTime}>{endLabel}</Text>
          </View>
          <View style={[styles.seatBadge, openSeats === 0 && styles.waitlistBadge]}>
            <Text style={[styles.seatText, openSeats === 0 && styles.waitlistText]}>{seatLabel}</Text>
          </View>
        </View>

        <Text numberOfLines={2} style={styles.title}>{event.title}</Text>
        <Text numberOfLines={1} style={styles.detail}>
          {event.difficulty} · {event.teachingLevel}
        </Text>

        <View style={styles.hostRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{event.host.name.slice(0, 1)}</Text>
          </View>
          <Text numberOfLines={1} style={styles.hostText}>
            {event.host.name} · {event.host.gamesHosted} hosted
          </Text>
          <ShieldCheck size={14} color={colors.green} strokeWidth={2.4} />
        </View>
      </View>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 152,
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.medium,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  artworkWrap: { position: 'relative', width: 118, backgroundColor: colors.tealSoft },
  artwork: { width: '100%', height: '100%' },
  distanceBadge: {
    position: 'absolute',
    left: spacing.xs,
    bottom: spacing.xs,
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.yellow,
  },
  distanceText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 11 },
  content: { minWidth: 0, flex: 1, gap: 6, padding: spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.xs },
  timeGroup: { minWidth: 0, flex: 1 },
  startTime: { color: colors.coralDark, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  endTime: { color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  seatBadge: { minHeight: 26, justifyContent: 'center', paddingHorizontal: 8, borderRadius: radii.pill, backgroundColor: colors.greenSoft },
  waitlistBadge: { backgroundColor: colors.yellowSoft },
  seatText: { color: colors.green, fontFamily: fonts.bold, fontSize: 11 },
  waitlistText: { color: colors.ink },
  title: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 17, lineHeight: 21 },
  detail: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  hostRow: { marginTop: 'auto', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.teal },
  avatarText: { color: colors.surface, fontFamily: fonts.bold, fontSize: 11 },
  hostText: { minWidth: 0, flex: 1, color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 11 },
});