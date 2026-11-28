import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, PanResponder, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../lib/icons';
import { readBytes, type Picked } from '../lib/media';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { useTheme } from '../hooks/useTheme';
import { font } from '../theme/type';

type Item = { picked: Picked; caption: string; twice: boolean };
type Frame = { x: number; y: number; w: number; h: number };
const MIN = 70;
const RATIOS: { label: string; value: number | null }[] = [
  { label: 'Free', value: null },
  { label: 'Square', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '16:9', value: 16 / 9 },
];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

async function render(picked: Picked, ops: (ctx: ReturnType<typeof ImageManipulator.manipulate>) => void): Promise<Picked> {
  const ctx = ImageManipulator.manipulate(picked.uri);
  ops(ctx);
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const data = await readBytes(out.uri);
  return { ...picked, uri: out.uri, width: out.width, height: out.height, size: data.byteLength, data, mime: 'image/jpeg' };
}

// Crop frame: drag the box to move it, drag a corner to resize it.
function Cropper({ picked, onCancel, onDone }: { picked: Picked; onCancel: () => void; onDone: (p: Picked) => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const areaW = width - 24;
  const areaH = height - insets.top - insets.bottom - 220;
  const ow = picked.width ?? areaW;
  const oh = picked.height ?? areaH;
  const fit = Math.min(areaW / ow, areaH / oh);
  const dw = ow * fit;
  const dh = oh * fit;
  const [ratio, setRatio] = useState<number | null>(null);
  const [frame, setFrame] = useState<Frame>({ x: 0, y: 0, w: dw, h: dh });
  const [busy, setBusy] = useState(false);
  const fr = useRef(frame);
  fr.current = frame;
  const ratioRef = useRef(ratio);
  ratioRef.current = ratio;
  const start = useRef(frame);

  function pickRatio(r: number | null) {
    setRatio(r);
    if (r == null) return;
    let w = Math.min(dw, dh * r);
    let h = w / r;
    if (h > dh) {
      h = dh;
      w = h * r;
    }
    setFrame({ x: (dw - w) / 2, y: (dh - h) / 2, w, h });
  }

  const move = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          start.current = fr.current;
        },
        onPanResponderMove: (_e, g) => {
          const s = start.current;
          setFrame({ ...s, x: clamp(s.x + g.dx, 0, dw - s.w), y: clamp(s.y + g.dy, 0, dh - s.h) });
        },
      }),
    [dw, dh],
  );

  function corner(cx: 0 | 1, cy: 0 | 1) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start.current = fr.current;
      },
      onPanResponderMove: (_e, g) => {
        const s = start.current;
        const fx = cx === 0 ? s.x + s.w : s.x;
        const fy = cy === 0 ? s.y + s.h : s.y;
        const mx = clamp((cx === 0 ? s.x : s.x + s.w) + g.dx, 0, dw);
        const my = clamp((cy === 0 ? s.y : s.y + s.h) + g.dy, 0, dh);
        const left = mx < fx;
        const up = my < fy;
        const maxW = left ? fx : dw - fx;
        const maxH = up ? fy : dh - fy;
        const r = ratioRef.current;
        let w = Math.max(MIN, Math.abs(mx - fx));
        let h = r ? w / r : Math.max(MIN, Math.abs(my - fy));
        if (w > maxW) {
          w = maxW;
          if (r) h = w / r;
        }
        if (h > maxH) {
          h = maxH;
          if (r) w = h * r;
        }
        setFrame({ x: left ? fx - w : fx, y: up ? fy - h : fy, w, h });
      },
    });
  }
  const tl = useMemo(() => corner(0, 0), [dw, dh]); // eslint-disable-line react-hooks/exhaustive-deps
  const tr = useMemo(() => corner(1, 0), [dw, dh]); // eslint-disable-line react-hooks/exhaustive-deps
  const bl = useMemo(() => corner(0, 1), [dw, dh]); // eslint-disable-line react-hooks/exhaustive-deps
  const br = useMemo(() => corner(1, 1), [dw, dh]); // eslint-disable-line react-hooks/exhaustive-deps

  async function apply() {
    setBusy(true);
    try {
      const k = ow / dw;
      const next = await render(picked, (ctx) =>
        ctx.crop({ originX: Math.round(frame.x * k), originY: Math.round(frame.y * k), width: Math.max(1, Math.round(frame.w * k)), height: Math.max(1, Math.round(frame.h * k)) }),
      );
      onDone(next);
    } catch {
      setBusy(false);
      onCancel();
    }
  }

  const handle = (pos: { left: number; top: number }, pan: ReturnType<typeof corner>) => (
    <View {...pan.panHandlers} style={[{ position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pos]}>
      <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' }} />
    </View>
  );

  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel crop" onPress={onCancel} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={24} color="#fff" />
        </Pressable>
        <Text style={{ flex: 1, color: '#fff', fontSize: 17, fontFamily: font.semibold }}>Crop</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: dw, height: dh }}>
          <Image source={{ uri: picked.uri }} style={{ width: dw, height: dh }} contentFit="fill" />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: dw, height: frame.y, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: frame.y + frame.h, width: dw, height: dh - frame.y - frame.h, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: frame.y, width: frame.x, height: frame.h, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: frame.x + frame.w, top: frame.y, width: dw - frame.x - frame.w, height: frame.h, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <View {...move.panHandlers} style={{ position: 'absolute', left: frame.x, top: frame.y, width: frame.w, height: frame.h, borderWidth: 2, borderColor: '#fff' }}>
            <View pointerEvents="none" style={{ position: 'absolute', left: '33.3%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.4)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: '66.6%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.4)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', top: '33.3%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.4)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', top: '66.6%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          </View>
          {handle({ left: frame.x - 22, top: frame.y - 22 }, tl)}
          {handle({ left: frame.x + frame.w - 22, top: frame.y - 22 }, tr)}
          {handle({ left: frame.x - 22, top: frame.y + frame.h - 22 }, bl)}
          {handle({ left: frame.x + frame.w - 22, top: frame.y + frame.h - 22 }, br)}
        </View>
      </View>
      <View style={{ height: 120, justifyContent: 'center', paddingHorizontal: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          {RATIOS.map((r) => (
            <Pressable key={r.label} accessibilityRole="button" onPress={() => pickRatio(r.value)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: ratio === r.value ? '#fff' : 'rgba(255,255,255,0.16)' }}>
              <Text style={{ color: ratio === r.value ? '#000' : '#fff', fontSize: 13, fontFamily: font.semibold }}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={apply} style={{ height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', opacity: busy ? 0.6 : 1 }}>
          {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontSize: 15, fontFamily: font.semibold }}>Done</Text>}
        </Pressable>
      </View>
    </View>
  );
}

// A video in the preview: plays with controls, and makes a small frame for the chat while you look.
function VideoPane({ uri, width, onThumb }: { uri: string; width: number; onThumb: (thumbUri: string) => void }) {
  const player = useVideoPlayer(uri);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [thumb] = await player.generateThumbnailsAsync(0.5);
        const ctx = ImageManipulator.manipulate(thumb as any);
        const ref = await ctx.renderAsync();
        const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
        if (alive) onThumb(out.uri);
      } catch {
        // No frame is fine. The chat shows a plain dark card.
      }
    })();
    return () => {
      alive = false;
    };
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps
  return <VideoView player={player} style={{ width, height: '100%' }} nativeControls contentFit="contain" />;
}

// Look at the photos before they go out. Swipe between them, crop or rotate, add a caption.
export function SendPreview({ picks, toName, onCancel, onSend }: { picks: Picked[]; toName: string; onCancel: () => void; onSend: (items: Item[]) => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const kb = useKeyboardHeight();
  const [items, setItems] = useState<Item[]>(() => picks.map((p) => ({ picked: p, caption: '', twice: false })));
  const [index, setIndex] = useState(0);
  const [cropping, setCropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<FlatList<Item>>(null);
  const cur = items[Math.min(index, items.length - 1)];

  useEffect(() => {
    if (index > items.length - 1) setIndex(Math.max(0, items.length - 1));
  }, [items.length, index]);

  function patch(i: number, change: Partial<Item>) {
    setItems((prev) => prev.map((it, k) => (k === i ? { ...it, ...change } : it)));
  }

  async function rotate() {
    if (!cur || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await render(cur.picked, (ctx) => ctx.rotate(90));
      patch(index, { picked: next });
    } catch {
      setError("Couldn't rotate that photo.");
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    if (items.length <= 1) {
      onCancel();
      return;
    }
    setItems((prev) => prev.filter((_, k) => k !== index));
  }

  if (!cur) return null;
  const imgH = '100%';

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={() => (cropping ? setCropping(false) : onCancel())}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top, paddingBottom: kb > 0 ? kb : insets.bottom }}>
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
          <View style={{ flex: 1 }} />
          {cur.picked.kind !== 'video' && (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Rotate" disabled={busy} onPress={rotate} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
                <Icon name="rotate" size={24} color="#fff" />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Crop" disabled={busy} onPress={() => setCropping(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
                <Icon name="crop" size={24} color="#fff" />
              </Pressable>
            </>
          )}
          {items.length > 1 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Remove this photo" onPress={remove} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="trash" size={22} color="#fff" />
            </Pressable>
          )}
        </View>

        <View style={{ flex: 1 }}>
          <FlatList
            ref={listRef}
            data={items}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(it, i) => it.picked.uri + i}
            getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item, index: at }) => (
              <View style={{ width, height: imgH, alignItems: 'center', justifyContent: 'center' }}>
                {item.picked.kind === 'video' ? (
                  <VideoPane uri={item.picked.uri} width={width} onThumb={(thumbUri) => setItems((prev) => prev.map((it, k) => (k === at ? { ...it, picked: { ...it.picked, thumbUri } } : it)))} />
                ) : (
                  <Image source={{ uri: item.picked.uri }} style={{ width, height: '100%' }} contentFit="contain" />
                )}
              </View>
            )}
          />
        </View>

        {items.length > 1 && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 8 }}>
            {items.map((it, i) => (
              <Pressable
                key={it.picked.uri + i}
                accessibilityRole="button"
                accessibilityLabel={'Photo ' + (i + 1)}
                onPress={() => {
                  setIndex(i);
                  listRef.current?.scrollToIndex({ index: i, animated: true });
                }}
                style={{ width: 46, height: 46, borderRadius: 8, overflow: 'hidden', borderWidth: i === index ? 2 : 0, borderColor: '#fff', opacity: i === index ? 1 : 0.6 }}
              >
                <Image source={{ uri: it.picked.thumbUri ?? it.picked.uri }} style={{ width: 46, height: 46 }} contentFit="cover" />
              </Pressable>
            ))}
          </View>
        )}

        {error ? <Text style={{ color: '#ff8a80', textAlign: 'center', fontSize: 13, fontFamily: font.regular, paddingBottom: 6 }}>{error}</Text> : null}

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingBottom: 10 }}>
          <View style={{ flex: 1, minHeight: 48, maxHeight: 120, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 16, justifyContent: 'center' }}>
            <TextInput
              accessibilityLabel="Caption"
              value={cur.caption}
              onChangeText={(t) => patch(index, { caption: t })}
              placeholder="Add a caption"
              placeholderTextColor="rgba(255,255,255,0.6)"
              multiline
              autoCapitalize="sentences"
              autoCorrect
              spellCheck
              maxLength={1000}
              style={{ color: '#fff', fontSize: 16, fontFamily: font.regular, paddingVertical: 10 }}
            />
          </View>
          {cur.picked.kind !== 'video' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cur.twice ? 'View twice is on' : 'View twice is off'}
            onPress={() => patch(index, { twice: !cur.twice })}
            style={{ height: 48, paddingHorizontal: 14, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: cur.twice ? '#fff' : 'rgba(255,255,255,0.14)' }}
          >
            <Icon name={cur.twice ? 'eye' : 'eyeOff'} size={18} color={cur.twice ? '#000' : '#fff'} />
            <Text style={{ color: cur.twice ? '#000' : '#fff', fontSize: 13, fontFamily: font.semibold }}>View twice</Text>
          </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={'Send to ' + toName} disabled={busy} onPress={() => onSend(items)} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: busy ? 0.6 : 1 }}>
            <Icon name="send" size={22} color="#fff" />
          </Pressable>
        </View>
      </View>
      {cropping && (
        <Cropper
          picked={cur.picked}
          onCancel={() => setCropping(false)}
          onDone={(p) => {
            patch(index, { picked: p });
            setCropping(false);
          }}
        />
      )}
    </Modal>
  );
}
