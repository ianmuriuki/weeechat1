import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../hooks/useTheme';
import { Icon } from '../lib/icons';
import { useSignedUrl, type MediaRow, type Picked } from '../lib/media';
import { downloadVideo, localVideo } from '../lib/saveMedia';
import type { Message } from '../lib/chat';
import { timeLabel } from './MessageBubble';
import { font } from '../theme/type';

const sizeLabel = (bytes: number) => (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB');
const clock = (ms: number | null | undefined) => {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

function Ring({ fraction }: { fraction: number }) {
  const r = 24;
  const circ = 2 * Math.PI * r;
  return (
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={56} height={56} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={28} cy={28} r={r} stroke="rgba(255,255,255,0.3)" strokeWidth={3} fill="none" />
        <Circle cx={28} cy={28} r={r} stroke="#fff" strokeWidth={3} fill="none" strokeDasharray={circ} strokeDashoffset={circ * (1 - Math.max(0.03, fraction))} strokeLinecap="round" />
      </Svg>
      <Icon name="close" size={18} color="#fff" />
    </View>
  );
}

// A video in the chat, like WhatsApp: a preview with the size before you download, a progress ring while it
// downloads, then play. Videos you sent play straight away.
export function VideoBubble({
  message, media, local, mine, reactions, onPlay, onLongPress,
}: {
  message: Message;
  media?: MediaRow;
  local?: Picked;
  mine: boolean;
  reactions?: { emojis: string[]; total: number } | null;
  onPlay: (localUri: string | null) => void;
  onLongPress: () => void;
}) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [file, setFile] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const tp = (message as any).meta?.tp as string | undefined;
  const remoteThumb = useSignedUrl(tp ?? null);
  const thumb = remoteThumb ?? local?.thumbUri ?? null;

  useEffect(() => {
    let alive = true;
    if (media) void localVideo(media).then((p) => alive && setFile(p));
    return () => {
      alive = false;
    };
  }, [media?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = Math.min(300, Math.round(width * 0.72));
  const w0 = media?.width ?? local?.width ?? 16;
  const h0 = media?.height ?? local?.height ?? 9;
  const ratio = Math.min(1.6, Math.max(0.65, h0 / w0));
  const H = Math.round(W * ratio);
  const pending = !media;
  const ready = !pending && (mine || !!file);
  const bytes = media?.size_bytes ?? local?.size ?? 0;
  const duration = clock(media?.duration_ms ?? local?.durationMs);

  async function press() {
    if (pending) return;
    if (ready) {
      onPlay(file);
      return;
    }
    if (progress != null || !media) return;
    setFailed(false);
    setProgress(0);
    try {
      const path = await downloadVideo(media, setProgress);
      setFile(path);
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  }

  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginVertical: 2, marginBottom: reactions ? 14 : 2, padding: 3, borderRadius: 13, backgroundColor: mine ? c.bubbleOutgoing : c.bubbleIncoming }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Video" onPress={press} onLongPress={onLongPress} style={{ width: W, height: H, borderRadius: 10, overflow: 'hidden', backgroundColor: '#10161a', alignItems: 'center', justifyContent: 'center' }}>
        {thumb ? <Image source={{ uri: thumb }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} contentFit="cover" /> : null}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: ready ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.35)' }} />
        {pending ? (
          <ActivityIndicator color="#fff" />
        ) : ready ? (
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="play" size={26} color="#fff" filled />
          </View>
        ) : progress != null ? (
          <Ring fraction={progress} />
        ) : (
          <View style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <Icon name="download" size={20} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 14, fontFamily: font.semibold }}>{failed ? 'Retry' : sizeLabel(bytes)}</Text>
          </View>
        )}
        <View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Icon name="video" size={13} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 11, fontFamily: font.regular }}>{duration || sizeLabel(bytes)}</Text>
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', right: 8, bottom: 8, paddingHorizontal: 7, height: 22, justifyContent: 'center', borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Text style={{ color: '#fff', fontSize: 11, fontFamily: font.regular }}>{timeLabel(message.created_at)}</Text>
        </View>
      </Pressable>
      {message.body ? <Text style={{ color: c.text, fontSize: 15, fontFamily: font.regular, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 3, maxWidth: W }}>{message.body}</Text> : null}
      {reactions ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 10, bottom: -12, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, height: 24, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider }}>
          <Text style={{ fontSize: 13 }}>{reactions.emojis.join('')}</Text>
          {reactions.total > 1 ? <Text style={{ color: c.textSecondary, fontSize: 12, fontFamily: font.regular }}>{reactions.total}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
