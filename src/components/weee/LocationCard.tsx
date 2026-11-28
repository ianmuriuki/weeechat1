import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { font } from '../../theme/type';
import { BLOCK_INK } from '../../theme/weee';
import { Card } from './Card';

type Row = { user_id: string; lat: number; lng: number; accuracy: number | null; updated_at: string };

function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function distanceText(m: number) {
  if (m < 100) return 'Together';
  if (m < 1000) return Math.round(m / 10) * 10 + ' m';
  if (m < 100000) return (m / 1000).toFixed(1) + ' km';
  return Math.round(m / 1000).toLocaleString() + ' km';
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' d ago';
}

// How far apart you two are. Both people have to share. Location updates while the app is open.
export function LocationCard({ userId, partnerId, partnerName, wide }: { userId: string; partnerId: string; partnerName: string | null; wide?: boolean }) {
  const [mine, setMine] = useState<Row | null>(null);
  const [theirs, setTheirs] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [, setTick] = useState(0);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const lastSent = useRef(0);
  const first = (partnerName ?? '').split(' ')[0] || 'Your friend';
  const flagKey = 'weeez.loc.on.' + userId;
  const askedKey = 'weeez.loc.asked.' + userId;

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('wee_locations').select('user_id, lat, lng, accuracy, updated_at').in('user_id', [userId, partnerId]);
    if (error) return;
    const rows = (data ?? []) as Row[];
    setMine(rows.find((r) => r.user_id === userId) ?? null);
    setTheirs(rows.find((r) => r.user_id === partnerId) ?? null);
  }, [userId, partnerId]);

  const send = useCallback(async (pos: Location.LocationObject) => {
    const now = Date.now();
    if (now - lastSent.current < 20000) return;
    lastSent.current = now;
    const { error } = await supabase.rpc('set_my_location', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_accuracy: pos.coords.accuracy ?? null });
    if (error) {
      lastSent.current = 0;
      setMessage(/internet/i.test(error.message) ? 'No internet connection. Your location will update when you are back online.' : "Couldn't update your location.");
      return;
    }
    setMessage('');
    setMine({ user_id: userId, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy ?? null, updated_at: new Date().toISOString() });
  }, [userId]);

  const watch = useCallback(async () => {
    if (watcher.current) return;
    try {
      watcher.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 30000, distanceInterval: 25 }, (pos) => void send(pos));
    } catch {
      setMessage("Couldn't read your location. Check that location is turned on.");
    }
  }, [send]);

  const start = useCallback(async () => {
    setBusy(true);
    setMessage('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setMessage('Location is off for Weeez. Allow it in your phone settings to share how far apart you are.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      lastSent.current = 0;
      await send(pos);
      await AsyncStorage.setItem(flagKey, '1');
      await watch();
    } catch {
      setMessage("Couldn't read your location. Check that location is turned on.");
    } finally {
      setBusy(false);
    }
  }, [send, watch, flagKey]);

  const stop = useCallback(async () => {
    setBusy(true);
    try {
      watcher.current?.remove();
      watcher.current = null;
      await AsyncStorage.removeItem(flagKey);
      const { error } = await supabase.rpc('stop_sharing_location');
      if (error) throw error;
      setMine(null);
      setMessage('');
    } catch {
      setMessage("Couldn't stop sharing. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }, [flagKey]);

  useEffect(() => {
    void load();
    let alive = true;
    (async () => {
      try {
        const on = await AsyncStorage.getItem(flagKey);
        const asked = await AsyncStorage.getItem(askedKey);
        const perm = await Location.getForegroundPermissionsAsync();
        if (!alive) return;
        if (on && perm.status === 'granted') {
          const last = await Location.getLastKnownPositionAsync();
          if (last) void send(last);
          void watch();
        } else if (!asked) {
          // First time on this page: ask once. Sharing is on by default once allowed.
          await AsyncStorage.setItem(askedKey, '1');
          void start();
        }
      } catch {}
    })();
    const channelName = 'wee-loc-' + userId + '-' + partnerId;
    supabase.getChannels().filter((c) => c.topic === 'realtime:' + channelName).forEach((c) => void supabase.removeChannel(c));
    const ch = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wee_locations' }, () => void load())
      .subscribe();
    const timer = setInterval(() => {
      setTick((n) => n + 1);
      void load();
    }, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
      watcher.current?.remove();
      watcher.current = null;
      void supabase.removeChannel(ch);
    };
  }, [load, send, watch, start, flagKey, askedKey, userId, partnerId]);

  const both = mine && theirs;
  const dist = both ? meters(mine, theirs) : null;

  const big = dist != null ? distanceText(dist) : null;
  const line =
    mine && theirs && dist != null
      ? dist < 100
        ? 'You are in the same place.'
        : 'apart'
      : mine
        ? first + " hasn't shared their location yet."
        : theirs
          ? first + ' is sharing. Turn yours on to see the distance.'
          : 'Share your locations to see how far apart you are.';

  return (
    <Card tone="moss" glow pad={wide ? 28 : 22}>
      <View style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' }}>
        <Text style={{ color: '#ffffff', fontSize: 11, fontFamily: font.semibold }}>Distance</Text>
      </View>
      {big && dist != null && dist >= 100 ? (
        <Text accessibilityLabel={'You are ' + big + ' apart'} style={{ color: '#ffffff', fontSize: 44, lineHeight: 48, fontFamily: font.semibold, letterSpacing: -1.2, marginTop: 12 }}>
          {big}
          <Text style={{ fontSize: 18, fontFamily: font.regular, letterSpacing: 0, opacity: 0.7 }}>{'  ' + line}</Text>
        </Text>
      ) : (
        <Text style={{ color: '#ffffff', fontSize: 22, lineHeight: 28, fontFamily: font.semibold, letterSpacing: -0.4, marginTop: 12 }}>{line}</Text>
      )}
      {mine && theirs ? (
        <Text style={{ color: '#ffffff', opacity: 0.6, fontSize: 13, fontFamily: font.regular, marginTop: 8 }}>
          {first + ' updated ' + ago(theirs.updated_at) + '. You updated ' + ago(mine.updated_at) + '.'}
        </Text>
      ) : null}
      {message ? <Text style={{ color: '#ffffff', opacity: 0.75, fontSize: 13, fontFamily: font.regular, marginTop: 10 }}>{message}</Text> : null}
      <View style={{ flexDirection: 'row', marginTop: 18 }}>
        {mine ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={stop} style={{ minHeight: 48, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)', opacity: busy ? 0.6 : 1 }}>
            <Text style={{ color: '#ffffff', fontSize: 14, fontFamily: font.semibold }}>Stop sharing</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" disabled={busy} onPress={start} style={{ minHeight: 48, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', opacity: busy ? 0.6 : 1 }}>
            <Text style={{ color: BLOCK_INK, fontSize: 14, fontFamily: font.semibold }}>Share my location</Text>
          </Pressable>
        )}
      </View>
      <Text style={{ color: '#ffffff', opacity: 0.5, fontSize: 12, fontFamily: font.regular, marginTop: 14 }}>
        Only the two of you can see this. It updates while the app is open.
      </Text>
    </Card>
  );
}
