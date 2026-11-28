import { useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../lib/icons';
import { downloadToGallery } from '../lib/saveMedia';
import { useSignedUrl, type MediaRow } from '../lib/media';
import { font } from '../theme/type';

type Info = { title: string; subtitle: string } | null;

function Page({ item, width, height, onTap }: { item: MediaRow; width: number; height: number; onTap: () => void }) {
  const url = useSignedUrl(item.storage_path);
  return (
    <Pressable accessibilityLabel="Photo" onPress={onTap} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      {url ? <Image source={{ uri: url }} style={{ width, height }} contentFit="contain" transition={120} /> : null}
    </Pressable>
  );
}

// Full screen photo viewer in the WhatsApp style: swipe sideways for the next photo, tap to hide the bars,
// download to the phone, and reply to the photo straight from here.
export function MediaViewer({
  items,
  index,
  onIndex,
  onClose,
  note,
  info,
  onReply,
}: {
  items: MediaRow[];
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  note?: string;
  info?: (m: MediaRow) => Info;
  onReply?: (m: MediaRow) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [bars, setBars] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = index != null && items.length > 0;
  const current = open ? items[Math.min(index as number, items.length - 1)] : null;
  const meta = current && info ? info(current) : null;

  function say(text: string) {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }

  async function download() {
    if (!current || saving != null) return;
    setSaving(0);
    try {
      await downloadToGallery(current, setSaving);
      say('Saved to your gallery');
    } catch (e: any) {
      say(/Allow Weeez/.test(e?.message ?? '') ? e.message : "Couldn't save. Check your connection.");
    } finally {
      setSaving(null);
    }
  }

  function close() {
    setBars(true);
    onClose();
  }

  return (
    <Modal visible={open} animationType="fade" transparent={false} statusBarTranslucent onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {open && (
          <FlatList
            data={items}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(m) => m.id}
            initialScrollIndex={Math.min(index as number, items.length - 1)}
            getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
            windowSize={3}
            initialNumToRender={1}
            onMomentumScrollEnd={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / width);
              if (i !== index && i >= 0 && i < items.length) onIndex(i);
            }}
            renderItem={({ item }) => <Page item={item} width={width} height={height} onTap={() => setBars((b) => !b)} />}
          />
        )}
        {bars && (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
            <View style={{ paddingTop: insets.top, height: 60 + insets.top, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, backgroundColor: 'rgba(0,0,0,0.55)' }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={close} hitSlop={8} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="arrowLeft" size={24} color="#fff" />
              </Pressable>
              <View style={{ flex: 1, paddingLeft: 4 }}>
                {meta ? (
                  <>
                    <Text numberOfLines={1} style={{ color: '#fff', fontSize: 17, fontFamily: font.semibold }}>{meta.title}</Text>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, fontFamily: font.regular }}>{meta.subtitle}</Text>
                  </>
                ) : null}
              </View>
              {!note && (
                <Pressable accessibilityRole="button" accessibilityLabel="Download photo" onPress={download} hitSlop={8} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                  {saving != null ? <ActivityIndicator color="#fff" /> : <Icon name="download" size={24} color="#fff" />}
                </Pressable>
              )}
            </View>
          </View>
        )}
        {bars && (
          <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 10, paddingHorizontal: 12, backgroundColor: 'rgba(0,0,0,0.55)', paddingTop: 10 }}>
            {items.length > 1 && index != null ? (
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13, fontFamily: font.regular, textAlign: 'center', marginBottom: 8 }}>
                {Math.min(index, items.length - 1) + 1} of {items.length}
              </Text>
            ) : null}
            {note ? (
              <Text style={{ color: '#fff', fontSize: 15, fontFamily: font.semibold, textAlign: 'center', paddingVertical: 10 }}>{note}</Text>
            ) : onReply && current ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reply to this photo"
                onPress={() => {
                  onReply(current);
                  close();
                }}
                style={{ height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.16)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 10 }}
              >
                <Icon name="reply" size={20} color="#fff" />
                <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 16, fontFamily: font.regular }}>Reply</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        {toast ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 100, alignItems: 'center' }}>
            <View style={{ backgroundColor: 'rgba(40,40,40,0.95)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 }}>
              <Text style={{ color: '#fff', fontSize: 14, fontFamily: font.regular }}>{toast}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
