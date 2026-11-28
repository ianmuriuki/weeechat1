import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../lib/icons';
import type { MediaRow } from '../lib/media';
import { downloadToGallery } from '../lib/saveMedia';
import { font } from '../theme/type';

function Player({ source }: { source: string }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ flex: 1 }} nativeControls contentFit="contain" allowsFullscreen />;
}

// Full screen video with the phone's own playback controls. Back closes, the arrow saves to the gallery.
export function VideoViewer({ source, media, onClose }: { source: string | null; media?: MediaRow; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function say(text: string) {
    setToast(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2400);
  }

  async function save() {
    if (!media || saving != null) return;
    setSaving(0);
    try {
      await downloadToGallery(media, setSaving);
      say('Saved to your gallery');
    } catch (e: any) {
      say(/Allow Weeez/.test(e?.message ?? '') ? e.message : "Couldn't save. Check your connection.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Modal visible={!!source} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {source ? <Player source={source} /> : null}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top, height: 60 + insets.top, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onClose} hitSlop={8} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="arrowLeft" size={24} color="#fff" />
          </Pressable>
          <View style={{ flex: 1 }} />
          {media && (
            <Pressable accessibilityRole="button" accessibilityLabel="Save to gallery" onPress={save} hitSlop={8} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              {saving != null ? <ActivityIndicator color="#fff" /> : <Icon name="download" size={24} color="#fff" />}
            </Pressable>
          )}
        </View>
        {toast ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 90, alignItems: 'center' }}>
            <View style={{ backgroundColor: 'rgba(40,40,40,0.95)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 }}>
              <Text style={{ color: '#fff', fontSize: 14, fontFamily: font.regular }}>{toast}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
