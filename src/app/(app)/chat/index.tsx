import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ChatScreen from '../../../screens/ChatScreen';
import { Avatar } from '../../../components/Primitives';
import { Logo } from '../../../components/Logo';
import { Ticks } from '../../../components/Ticks';
import { timeLabel } from '../../../components/MessageBubble';
import { Icon } from '../../../lib/icons';
import type { ConversationSummary } from '../../../lib/chat';
import { useInbox } from '../../../lib/inbox';
import { ActionSheet, type SheetState } from '../../../components/ActionSheet';
import { useSession } from '../../../lib/session';
import { supabase } from '../../../lib/supabase';
import { useTheme } from '../../../hooks/useTheme';
import { space, fontSize, radius } from '../../../theme/tokens';
import { font } from '../../../theme/type';

function shortWhen(iso: string) {
  return new Date(iso).toDateString() === new Date().toDateString()
    ? timeLabel(iso)
    : new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function ChatList({ userId }: { userId: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { conversations, loading, error, reload: load, typing } = useInbox();
  const { profile } = useSession();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  // Your own chat, always at the top. The server creates it once and gives back the same one every time.
  const [selfId, setSelfId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const storeKey = 'weeez.selfchat.' + userId;
    let known: string | null = null;
    AsyncStorage.getItem(storeKey).then((v) => {
      if (v && alive) {
        known = v;
        setSelfId(v);
      }
    }).catch(() => {});
    supabase.rpc('get_self_chat').then(({ data, error: err }) => {
      if (err || !data || !alive) return;
      setSelfId(data as string);
      AsyncStorage.setItem(storeKey, data as string).catch(() => {});
      if (known !== data) load();
    }, () => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  function preview(last: ConversationSummary['last']) {
    if (!last) return 'No messages yet';
    if (last.deleted_at) return 'This message was deleted';
    if (last.kind === 'image') return 'Photo';
    if (last.kind === 'file') return 'File';
    if (last.kind === 'voice') return 'Voice message';
    if (last.kind === 'gif') return 'GIF';
    if (last.kind === 'video') return 'Video';
    if (last.kind === 'sticker') return 'Sticker';
    return last.body ?? '';
  }

  async function togglePin(id: string, pinned: boolean) {
    const { error: err } = await supabase.rpc('set_chat_pin', { p_conversation: id, p_pinned: pinned });
    if (err) setSheet({ title: pinned ? "Couldn't pin" : "Couldn't unpin", message: /3 chats/.test(err.message) ? 'You can pin up to 3 chats. Unpin one first.' : 'Check your connection and try again.', actions: [], cancelLabel: 'OK' });
    else load();
  }

  // Chats with a deactivated or rejected account leave the list. They return if the account is approved again.
  const [inactive, setInactive] = useState<Set<string>>(new Set());
  // The list of hidden accounts is kept on the phone, so they are gone from the very first frame after opening.
  useEffect(() => {
    AsyncStorage.getItem('weeez.inactive').then((raw) => {
      if (raw) setInactive((prev) => new Set([...prev, ...(JSON.parse(raw) as string[])]));
    }).catch(() => {});
  }, []);
  useEffect(() => {
    const ids = conversations.filter((x) => x.kind === 'direct' && x.other?.id).map((x) => x.other!.id);
    if (!ids.length) return;
    let alive = true;
    supabase
      .from('profiles')
      .select('id, status')
      .in('id', ids)
      .then(({ data }) => {
        if (alive && data) {
          const next = new Set(data.filter((r) => r.status && r.status !== 'approved').map((r) => r.id as string));
          setInactive(next);
          AsyncStorage.setItem('weeez.inactive', JSON.stringify([...next])).catch(() => {});
        }
      });
    return () => {
      alive = false;
    };
  }, [conversations]);

  const visibleConversations = useMemo(() => {
    const text = query.trim().toLowerCase();
    return conversations.filter((conversation) => {
      if (conversation.kind === 'direct' && conversation.other?.id && inactive.has(conversation.other.id)) return false;
      const name = conversation.kind === 'direct' ? conversation.other?.display_name ?? 'Chat' : conversation.title ?? 'Group chat';
      const matchesQuery = !text || name.toLowerCase().includes(text) || preview(conversation.last).toLowerCase().includes(text);
      const matchesFilter = filter === 'all' || (filter === 'unread' ? conversation.unread > 0 : conversation.kind === 'group');
      return matchesQuery && matchesFilter;
    }).sort((a, b) => (a.id === selfId ? -1 : 0) - (b.id === selfId ? -1 : 0));
  }, [conversations, filter, query, inactive, selfId]);

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <ActionSheet sheet={sheet} onClose={() => setSheet(null)} />
      <View style={{ height: 64, paddingHorizontal: space[5], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Logo size={28} stroke={c.primary} fill={c.surface} />
          <Text style={{ color: c.primary, fontSize: fontSize.title, fontFamily: font.semibold, letterSpacing: -0.4 }}>Weeez</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={() => router.push('/settings' as never)}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="more" size={22} color={c.textSecondary} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: space[5], gap: space[3], paddingBottom: space[3] }}>
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], borderRadius: radius.md, backgroundColor: c.surfaceSubtle }}>
          <Icon name="search" size={19} color={c.textSecondary} />
          <TextInput
            accessibilityLabel="Search chats"
            placeholder="Search chats"
            placeholderTextColor={c.textSecondary}
            value={query}
            onChangeText={setQuery}
            style={{ flex: 1, color: c.text, fontSize: fontSize.label, fontFamily: font.regular }}
          />
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space[2] }}>
          {([
            ['all', 'All'],
            ['unread', 'Unread'],
            ['groups', 'Groups'],
          ] as const).map(([value, label]) => {
            const selected = filter === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                onPress={() => setFilter(value)}
                style={{ minHeight: 36, paddingHorizontal: space[4], borderRadius: radius.full, justifyContent: 'center', backgroundColor: selected ? c.primary : c.surfaceSubtle }}
              >
                <Text style={{ color: selected ? c.onPrimary : c.textSecondary, fontSize: fontSize.meta, fontFamily: selected ? font.semibold : font.medium }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {loading ? (
        <View style={{ paddingHorizontal: space[5], gap: space[4] }}>
          {[0, 1, 2].map((item) => <View key={item} style={{ height: 64, borderRadius: radius.md, backgroundColor: c.surfaceSubtle }} />)}
        </View>
      ) : error ? (
        <View style={{ alignItems: 'center', paddingHorizontal: space[5], paddingTop: space[10], gap: space[3] }}>
          <Icon name="lock" size={30} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: fontSize.body, fontFamily: font.semibold }}>Chats are unavailable</Text>
          <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular, textAlign: 'center' }}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={load} style={{ minHeight: 44, paddingHorizontal: space[5], borderRadius: radius.full, borderWidth: 1, borderColor: c.divider, justifyContent: 'center' }}>
            <Text style={{ color: c.primary, fontSize: fontSize.label, fontFamily: font.semibold }}>Try again</Text>
          </Pressable>
        </View>
      ) : conversations.length === 0 ? (
        <View style={{ alignItems: 'center', paddingHorizontal: space[5], paddingTop: space[10], gap: space[3] }}>
          <Icon name="chat" size={30} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: fontSize.body, fontFamily: font.semibold }}>No chats yet</Text>
          <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular, textAlign: 'center' }}>Add a friend to start a conversation.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/friends' as never)} style={{ minHeight: 44, paddingHorizontal: space[5], borderRadius: radius.full, backgroundColor: c.primary, justifyContent: 'center' }}>
            <Text style={{ color: c.onPrimary, fontSize: fontSize.label, fontFamily: font.semibold }}>Find a friend</Text>
          </Pressable>
        </View>
      ) : visibleConversations.length === 0 ? (
        <View style={{ alignItems: 'center', paddingHorizontal: space[5], paddingTop: space[10], gap: space[3] }}>
          <Icon name="search" size={30} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: fontSize.body, fontFamily: font.semibold }}>No matching chats</Text>
          <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular, textAlign: 'center' }}>Try another search or category.</Text>
        </View>
      ) : (
        <View>
          {visibleConversations.map((conversation) => {
            const isSelf = conversation.id === selfId;
            const name = isSelf ? (profile?.display_name?.trim() || 'You') + ' (You)' : conversation.kind === 'direct' ? conversation.other?.display_name ?? 'Chat' : conversation.title ?? 'Group chat';
            const mine = conversation.last?.sender_id === userId;
            const tick = conversation.last?.read_at ? 'read' : conversation.last?.delivered_at ? 'delivered' : 'sent';
            return (
              <Pressable
                key={conversation.id}
                accessibilityRole="button"
                accessibilityLabel={'Open chat with ' + name}
                onPress={() => router.push(('/chat/room?conversationId=' + conversation.id) as never)}
                onLongPress={() => setSheet({ title: name, actions: [{ label: conversation.pinned_at ? 'Unpin chat' : 'Pin chat', icon: 'pin', run: () => void togglePin(conversation.id, !conversation.pinned_at) }] })}
                style={({ pressed }) => ({ minHeight: 76, paddingVertical: 10, paddingHorizontal: space[5], flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: pressed ? c.hover : 'transparent' })}
              >
                <Avatar viewable name={name} color={c.avatarIann} path={isSelf ? profile?.avatar_path : conversation.kind === 'direct' ? conversation.other?.avatar_path : conversation.avatar_path} />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
                    <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text numberOfLines={1} style={{ flexShrink: 1, color: c.text, fontSize: 15, fontFamily: font.semibold }}>{name}</Text>
                      {!!conversation.pinned_at && <View accessibilityLabel="Pinned"><Icon name="pin" filled size={16} color={c.textSecondary} /></View>}
                    </View>
                    {conversation.last && <Text style={{ color: conversation.unread > 0 ? c.primary : c.textSecondary, fontSize: fontSize.meta, fontFamily: font.regular }}>{shortWhen(conversation.last.created_at)}</Text>}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      {mine && <Ticks state={tick} />}
                      <Text numberOfLines={1} style={{ flex: 1, color: typing[conversation.id] ? c.primary : c.textSecondary, fontSize: fontSize.label, fontFamily: typing[conversation.id] ? font.medium : font.regular }}>{typing[conversation.id] ? 'typing' : preview(conversation.last)}</Text>
                    </View>
                    {conversation.unread > 0 && <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onAccent, fontSize: fontSize.caption, fontFamily: font.semibold }}>{conversation.unread > 99 ? '99+' : conversation.unread}</Text></View>}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

export default function ChatsIndex() {
  const { width } = useWindowDimensions();
  const { session } = useSession();
  if (!session) return null;
  // Wide screens use the desktop shell, where the chat fills the right pane.
  if (width > 820) return <ChatScreen userId={session.user.id} />;
  return <ChatList userId={session.user.id} />;
}
