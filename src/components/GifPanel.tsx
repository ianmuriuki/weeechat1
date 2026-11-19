import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../hooks/useTheme';
import { giphyFetch, giphyReady, type GifItem, type GifPick } from '../lib/giphy';
import { space, fontSize, radius } from '../theme/tokens';
import { font } from '../theme/type';

const RECENT_MAX = 30;
const recentKey = (kind: string) => 'weeez.recent.' + kind;

async function loadRecent(kind: string): Promise<GifItem[]> {
  try {
    const raw = await AsyncStorage.getItem(recentKey(kind));
    return raw ? (JSON.parse(raw) as GifItem[]) : [];
  } catch {
    return [];
  }
}

async function saveRecent(kind: string, item: GifItem) {
  try {
    const list = (await loadRecent(kind)).filter((i) => i.id !== item.id);
    await AsyncStorage.setItem(recentKey(kind), JSON.stringify([item, ...list].slice(0, RECENT_MAX)));
  } catch {}
}

// The grid of GIFs or stickers. The search box, the category chips and the tabs live in MediaPanel.
export function GifPanel({ kind, query, recent, expanded, onPick }: { kind: 'gif' | 'sticker'; query: string; recent: boolean; expanded: boolean; onPick: (g: GifPick) => void }) {
  const { c } = useTheme();
  const [items, setItems] = useState<GifItem[]>([]);
  const [recents, setRecents] = useState<GifItem[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [w, setW] = useState(0);
  const req = useRef(0);
  const busy = useRef(false);

  const load = useCallback(
    async (q: string, offset: number) => {
      const id = ++req.current;
      busy.current = true;
      if (offset === 0) setLoading(true);
      try {
        const r = await giphyFetch(kind, q, offset);
        if (id !== req.current) return;
        setItems((prev) => (offset ? [...prev, ...r.items] : r.items));
        setNext(r.next);
        setError('');
      } catch (e) {
        if (id !== req.current) return;
        setError(e instanceof Error && e.message === 'not-configured' ? 'GIF search is not set up in this app yet.' : "Couldn't load. Check your connection.");
      } finally {
        if (id === req.current) {
          setLoading(false);
          busy.current = false;
        }
      }
    },
    [kind],
  );

  useEffect(() => {
    if (!recent) return;
    let alive = true;
    void loadRecent(kind).then((l) => alive && setRecents(l));
    return () => {
      alive = false;
    };
  }, [recent, kind]);

  useEffect(() => {
    if (recent) return;
    if (!giphyReady) {
      setLoading(false);
      setError('GIF search is not set up in this app yet.');
      return;
    }
    const t = setTimeout(() => void load(query, 0), query ? 400 : 0);
    return () => clearTimeout(t);
  }, [query, recent, load]);

  const cols = kind === 'sticker' ? (expanded ? 5 : 4) : 3;
  const cell = Math.floor((w - space[2] * 2) / cols);
  const shown = recent ? recents : items;

  const pick = (item: GifItem) => {
    void saveRecent(kind, item);
    onPick({ kind, url: item.url, w: item.w, h: item.h });
  };

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: c.surface }}>
      {!recent && loading && items.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={c.primary} />
        </View>
      ) : !recent && error && items.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[3] }}>
          <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular, textAlign: 'center' }}>{error}</Text>
          {giphyReady && (
            <Pressable accessibilityRole="button" onPress={() => void load(query, 0)} style={{ minHeight: 40, paddingHorizontal: space[5], borderRadius: radius.full, borderWidth: 1, borderColor: c.divider, justifyContent: 'center' }}>
              <Text style={{ color: c.primary, fontSize: fontSize.label, fontFamily: font.semibold }}>Try again</Text>
            </Pressable>
          )}
        </View>
      ) : shown.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] }}>
          <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular, textAlign: 'center' }}>{recent ? 'Nothing here yet. The ones you send show up here.' : 'Nothing found. Try another word.'}</Text>
        </View>
      ) : (
        <FlatList
          key={cols}
          data={shown}
          numColumns={cols}
          keyExtractor={(i) => i.id}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={{ paddingHorizontal: space[2], paddingBottom: space[2] }}
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (!recent && next != null && !busy.current) void load(query, next);
          }}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={(kind === 'sticker' ? 'Send sticker ' : 'Send GIF ') + item.title}
              onPress={() => pick(item)}
              style={{ width: cell, height: cell, padding: 2 }}
            >
              <View style={{ flex: 1, borderRadius: kind === 'sticker' ? 4 : 6, overflow: 'hidden', backgroundColor: kind === 'sticker' ? 'transparent' : c.surfaceSubtle }}>
                <Image source={{ uri: item.thumb }} style={{ width: '100%', height: '100%' }} contentFit={kind === 'sticker' ? 'contain' : 'cover'} />
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
