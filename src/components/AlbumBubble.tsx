import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../hooks/useTheme';
import { useSignedUrl, type MediaRow } from '../lib/media';
import type { Message } from '../lib/chat';
import { timeLabel } from './MessageBubble';
import { font } from '../theme/type';

function Tile({ media, w, h, extra, onPress, onLongPress }: { media: MediaRow; w: number; h: number; extra?: number; onPress: () => void; onLongPress: () => void }) {
  const url = useSignedUrl(media.storage_path);
  return (
    <Pressable accessibilityLabel="Photo" onPress={onPress} onLongPress={onLongPress} style={{ width: w, height: h, borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.18)' }}>
      {url ? <Image source={{ uri: url }} style={{ width: w, height: h }} contentFit="cover" transition={100} /> : null}
      {extra ? (
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 26, fontFamily: font.semibold }}>{'+' + extra}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Photos sent together show as one album bubble, like WhatsApp.
export function AlbumBubble({ items, mediaMap, mine, reactions, onOpen, onLongPress }: { items: Message[]; mediaMap: Record<string, MediaRow>; mine: boolean; reactions?: { emojis: string[]; total: number } | null; onOpen: (m: Message) => void; onLongPress: (m: Message) => void }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const W = Math.min(300, Math.round(width * 0.72));
  const gap = 3;
  const half = (W - gap) / 2;
  const shown = items.slice(0, 4);
  const extra = items.length - 4;
  const tiles = shown.map((m, i) => ({ m, media: mediaMap[m.media_id as string] })).filter((t) => !!t.media);
  const tile = (i: number, w: number, h: number, more?: number) => (
    <Tile key={tiles[i].m.client_id} media={tiles[i].media} w={w} h={h} extra={more} onPress={() => onOpen(tiles[i].m)} onLongPress={() => onLongPress(tiles[i].m)} />
  );
  const last = items[items.length - 1];
  let grid;
  if (tiles.length === 2) {
    grid = <View style={{ flexDirection: 'row', gap }}>{tile(0, half, half * 1.3)}{tile(1, half, half * 1.3)}</View>;
  } else if (tiles.length === 3) {
    grid = (
      <View style={{ flexDirection: 'row', gap }}>
        {tile(0, half, half * 2 + gap)}
        <View style={{ gap }}>{tile(1, half, half)}{tile(2, half, half)}</View>
      </View>
    );
  } else {
    grid = (
      <View style={{ gap }}>
        <View style={{ flexDirection: 'row', gap }}>{tile(0, half, half)}{tile(1, half, half)}</View>
        <View style={{ flexDirection: 'row', gap }}>{tile(2, half, half)}{tile(3, half, half, extra > 0 ? extra : undefined)}</View>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginVertical: 2, marginBottom: reactions ? 14 : 2, padding: 3, borderRadius: 13, backgroundColor: mine ? c.bubbleOutgoing : c.bubbleIncoming }}>
      {grid}
      {reactions ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 10, bottom: -12, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, height: 24, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider }}>
          <Text style={{ fontSize: 13 }}>{reactions.emojis.join('')}</Text>
          {reactions.total > 1 ? <Text style={{ color: c.textSecondary, fontSize: 12, fontFamily: font.regular }}>{reactions.total}</Text> : null}
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', right: 10, bottom: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Text style={{ color: '#fff', fontSize: 11, fontFamily: font.regular }}>{timeLabel(last.created_at)}</Text>
      </View>
    </View>
  );
}
