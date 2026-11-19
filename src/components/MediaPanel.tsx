import { useRef, useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../hooks/useTheme';
import { Icon, type IconName } from '../lib/icons';
import { EmojiPanel } from './EmojiPanel';
import { GifPanel } from './GifPanel';
import type { GifPick } from '../lib/giphy';
import { space, fontSize, radius } from '../theme/tokens';
import { font } from '../theme/type';

type Mode = 'emoji' | 'gif' | 'sticker';

const CHIPS: { icon: string; label: string; term: string }[] = [
  { icon: '\u{1F44B}', label: 'Hi', term: 'hello' },
  { icon: '\u{1F602}', label: 'Haha', term: 'haha' },
  { icon: '❤️', label: 'Love', term: 'love' },
  { icon: '\u{1F622}', label: 'Sad', term: 'sad' },
  { icon: '\u{1F62E}', label: 'Wow', term: 'wow' },
  { icon: '\u{1F973}', label: 'Yay', term: 'yay' },
  { icon: '\u{1F44D}', label: 'Yes', term: 'thumbs up' },
  { icon: '\u{1F64F}', label: 'Thanks', term: 'thank you' },
  { icon: '\u{1F634}', label: 'Sleepy', term: 'sleepy' },
];

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={24} color={c.textSecondary} />
    </Pressable>
  );
}

// Emoji, GIFs and stickers in one panel, like WhatsApp. Drag the handle up (or tap it) to fill the screen, drag down or press back to return.
export function MediaPanel({ onEmoji, onGif, onKeyboard }: { onEmoji: (e: string) => void; onGif: (g: GifPick) => void; onKeyboard: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('emoji');
  const [expanded, setExpanded] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState(false);
  const modeRef = useRef<Mode>('emoji');
  modeRef.current = mode;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_e, g) => {
        if (modeRef.current === 'emoji') return;
        if (g.dy < -24) setExpanded(true);
        else if (g.dy > 24) setExpanded(false);
        else if (Math.abs(g.dy) < 6) setExpanded((v) => !v);
      },
    }),
  ).current;

  const choose = (m: Mode) => {
    setMode(m);
    setQ('');
    setRecent(false);
    setSearching(false);
    if (m === 'emoji') setExpanded(false);
  };
  const onChip = (term: string | null) => {
    if (term == null) {
      setRecent((r) => !r);
      setQ('');
    } else {
      setRecent(false);
      setQ((cur) => (cur === term ? '' : term));
    }
  };
  const pick = (g: GifPick) => {
    setExpanded(false);
    onGif(g);
  };

  const seg = (m: Mode, label: string, children: ReactNode) => (
    <Pressable
      key={m}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: mode === m }}
      onPress={() => choose(m)}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? c.surfaceSubtle : 'transparent' }}
    >
      {children}
    </Pressable>
  );

  const body = (isExpanded: boolean) => {
    const panelH = Math.round(Math.min(400, Math.max(320, height * 0.42)));
    const tint = (m: Mode) => (mode === m ? c.primary : c.textSecondary);
    return (
      <View style={{ flex: isExpanded ? 1 : undefined, height: isExpanded || mode === 'emoji' ? undefined : panelH, backgroundColor: c.surface, borderTopWidth: isExpanded ? 0 : 1, borderTopColor: c.divider }}>
        <View {...pan.panHandlers} accessibilityRole="button" accessibilityLabel={isExpanded ? 'Shrink panel' : 'Expand panel'} style={{ height: 26, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.divider }} />
        </View>

        {searching ? (
          <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingRight: space[3] }}>
            <RoundButton icon="arrowLeft" label="Close search" onPress={() => { setSearching(false); setQ(''); }} />
            <TextInput
              autoFocus
              accessibilityLabel={mode === 'sticker' ? 'Search stickers' : 'Search GIFs'}
              placeholder={mode === 'sticker' ? 'Search stickers' : 'Search GIFs'}
              placeholderTextColor={c.textSecondary}
              value={q}
              onChangeText={(v) => { setQ(v); setRecent(false); }}
              autoCorrect={false}
              style={{ flex: 1, height: 40, paddingHorizontal: space[4], borderRadius: radius.full, backgroundColor: c.surfaceSubtle, color: c.text, fontSize: fontSize.label, fontFamily: font.regular }}
            />
          </View>
        ) : (
          <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingRight: space[3] }}>
            {mode !== 'emoji' ? <RoundButton icon="search" label={mode === 'sticker' ? 'Search stickers' : 'Search GIFs'} onPress={() => setSearching(true)} /> : <View style={{ width: 44 }} />}
            <View accessibilityRole="tablist" style={{ flex: 1, height: 40, flexDirection: 'row', borderRadius: radius.full, borderWidth: 1, borderColor: c.divider, overflow: 'hidden' }}>
              {seg('emoji', 'Emoji', <Icon name="emoji" size={22} color={tint('emoji')} />)}
              {seg('gif', 'GIF', <Text style={{ color: tint('gif'), fontSize: fontSize.label, fontFamily: font.semibold, letterSpacing: 0.5 }}>GIF</Text>)}
              {seg('sticker', 'Stickers', <Icon name="sticker" size={22} color={tint('sticker')} />)}
            </View>
          </View>
        )}

        {mode !== 'emoji' && (
          <View style={{ height: 52 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ paddingHorizontal: space[3], gap: space[2], alignItems: 'center' }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Recent" accessibilityState={{ selected: recent }} onPress={() => onChip(null)} style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: recent ? c.surfaceSubtle : 'transparent', borderWidth: 1, borderColor: c.divider }}>
                <Icon name="clock" size={18} color={recent ? c.primary : c.textSecondary} />
              </Pressable>
              {CHIPS.map((ch) => {
                const active = !recent && q === ch.term;
                return (
                  <Pressable key={ch.label} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChip(ch.term)} style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: active ? c.surfaceSubtle : 'transparent', borderWidth: 1, borderColor: active ? c.primary : c.divider }}>
                    <Text style={{ fontSize: 16 }}>{ch.icon}</Text>
                    <Text style={{ color: active ? c.primary : c.text, fontSize: fontSize.label, fontFamily: font.medium }}>{ch.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={{ flex: mode === 'emoji' ? undefined : 1 }}>
          {mode === 'emoji' ? <EmojiPanel onPick={onEmoji} /> : <GifPanel key={mode} kind={mode} query={q.trim()} recent={recent} expanded={isExpanded} onPick={pick} />}
        </View>

        <View style={{ height: 48 + (isExpanded ? insets.bottom : 0), paddingBottom: isExpanded ? insets.bottom : 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[2], borderTopWidth: 1, borderTopColor: c.divider }}>
          <RoundButton icon={isExpanded ? 'arrowLeft' : 'keyboard'} label={isExpanded ? 'Back' : 'Show keyboard'} onPress={isExpanded ? () => setExpanded(false) : onKeyboard} />
          {mode !== 'emoji' && <Text style={{ color: c.textSecondary, fontSize: 10, fontFamily: font.medium, paddingRight: space[2] }}>Powered by GIPHY</Text>}
        </View>
      </View>
    );
  };

  if (expanded && mode !== 'emoji') {
    return (
      <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => setExpanded(false)}>
        <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>{body(true)}</View>
      </Modal>
    );
  }
  return body(false);
}
