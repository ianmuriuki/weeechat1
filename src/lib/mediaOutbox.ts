import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';
import { MESSAGE_COLS, type Message } from './chat';
import { readBytes, uploadMedia, type MediaRow, type Picked } from './media';

// Photos, videos, voice notes and files are saved on the phone before they are sent.
// They survive closing the app and go out on their own when the connection is back.
type Kind = 'image' | 'video' | 'voice' | 'file';
export type QueuedMedia = {
  client_id: string;
  conversation_id: string;
  media_id: string;
  kind: Kind;
  caption: string;
  max_views: number | null;
  created_at: string;
  failed?: boolean;
  file: Omit<Picked, 'data' | 'thumbUri'>;
  thumbUri?: string;
};

export type MediaOutboxEvent =
  | { type: 'sent'; conversationId: string; clientId: string; message: Message | null; media: MediaRow }
  | { type: 'failed'; conversationId: string; clientId: string };

const key = (uid: string) => 'weeez.mediaoutbox.' + uid;
const DIR = (FileSystem.documentDirectory ?? '') + 'outbox/';
const listeners = new Set<(e: MediaOutboxEvent) => void>();
const stores = new Map<string, Promise<QueuedMedia[]>>();

export function onMediaOutbox(l: (e: MediaOutboxEvent) => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
function emit(e: MediaOutboxEvent) {
  listeners.forEach((l) => {
    try {
      l(e);
    } catch {}
  });
}
function items(uid: string) {
  let p = stores.get(uid);
  if (!p) {
    p = AsyncStorage.getItem(key(uid))
      .then((raw) => (raw ? (JSON.parse(raw) as QueuedMedia[]) : []))
      .catch(() => [] as QueuedMedia[]);
    stores.set(uid, p);
  }
  return p;
}
async function persist(uid: string, arr: QueuedMedia[]) {
  try {
    await AsyncStorage.setItem(key(uid), JSON.stringify(arr));
  } catch {}
}

async function keepFile(uri: string, name: string): Promise<string> {
  try {
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
    const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'file';
    const to = DIR + Date.now() + '_' + Math.floor(Math.random() * 1e6) + '_' + safe;
    await FileSystem.copyAsync({ from: uri, to });
    return to;
  } catch {
    return uri;
  }
}
async function dropFile(uri?: string) {
  if (!uri || !uri.startsWith(DIR)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {}
}

export async function enqueueMedia(
  uid: string,
  picked: Picked,
  a: { client_id: string; conversationId: string; mediaId: string; kind: Kind; caption: string; maxViews: number | null; createdAt: string },
) {
  const arr = await items(uid);
  const found = arr.find((x) => x.client_id === a.client_id);
  if (found) {
    // A retry of something already saved: keep the saved file and just try again.
    found.failed = false;
    await persist(uid, arr);
    return;
  }
  const uri = await keepFile(picked.uri, picked.name);
  const thumbUri = picked.thumbUri ? await keepFile(picked.thumbUri, 'thumb.jpg') : undefined;
  const { data: _data, thumbUri: _t, ...file } = picked;
  arr.push({
    client_id: a.client_id,
    conversation_id: a.conversationId,
    media_id: a.mediaId,
    kind: a.kind,
    caption: a.caption,
    max_views: a.maxViews,
    created_at: a.createdAt,
    file: { ...file, uri },
    thumbUri,
  });
  await persist(uid, arr);
}

export function queuedMediaToMessage(uid: string, q: QueuedMedia): Message {
  return {
    id: 'local-' + q.client_id,
    conversation_id: q.conversation_id,
    sender_id: uid,
    client_id: q.client_id,
    kind: q.kind,
    body: q.caption || null,
    media_id: q.media_id,
    reply_to: null,
    max_views: q.max_views,
    views_used: 0,
    created_at: q.created_at,
    delivered_at: null,
    read_at: null,
    deleted_at: null,
    pending: !q.failed,
    failed: !!q.failed,
    local: { picked: { ...q.file, data: new Uint8Array(0), thumbUri: q.thumbUri } as Picked, mediaId: q.media_id },
  } as Message;
}

export async function queuedMediaFor(uid: string, conversationId: string): Promise<Message[]> {
  return (await items(uid)).filter((x) => x.conversation_id === conversationId).map((x) => queuedMediaToMessage(uid, x));
}

// True when the problem is the connection or a server hiccup, so the item should wait and try again.
function transient(e: any): boolean {
  const msg = String(e?.message ?? '');
  if (/No internet|Network request failed|network|timed out|Failed to fetch|aborted|OfflineError/i.test(msg) || e?.name === 'OfflineError') return true;
  const status = Number(e?.status ?? e?.statusCode ?? NaN);
  const code = String(e?.code ?? '');
  if (code.startsWith('PGRST3')) return true;
  if (!Number.isNaN(status)) return status >= 500 || status === 401 || status === 408 || status === 429;
  return !code;
}

async function run(uid: string): Promise<number> {
  const arr = await items(uid);
  let sent = 0;
  for (const q of [...arr]) {
    if (q.failed) continue;
    try {
      const data = await readBytes(q.file.uri);
      const picked = { ...q.file, data } as Picked;
      const row = await uploadMedia({ conversationId: q.conversation_id, userId: uid, mediaId: q.media_id, picked });
      let meta: { tp: string } | undefined;
      if (q.kind === 'video' && q.thumbUri) {
        try {
          const tp = q.conversation_id + '/' + q.media_id + '_t.jpg';
          const up = await supabase.storage.from('chat_media').upload(tp, await readBytes(q.thumbUri), { contentType: 'image/jpeg', upsert: true });
          if (!up.error) meta = { tp };
        } catch {
          // The video still sends without a preview frame.
        }
      }
      const { data: out, error } = await supabase
        .from('messages')
        .upsert(
          { conversation_id: q.conversation_id, sender_id: uid, client_id: q.client_id, kind: q.kind, body: q.caption || null, media_id: q.media_id, max_views: q.max_views, ...(meta ? { meta } : {}) },
          { onConflict: 'sender_id,client_id', ignoreDuplicates: true },
        )
        .select(MESSAGE_COLS);
      if (error) throw error;
      arr.splice(arr.indexOf(q), 1);
      await persist(uid, arr);
      await dropFile(q.file.uri);
      await dropFile(q.thumbUri);
      sent += 1;
      emit({ type: 'sent', conversationId: q.conversation_id, clientId: q.client_id, message: (out?.[0] as Message | undefined) ?? null, media: row });
    } catch (e) {
      if (transient(e)) return sent;
      q.failed = true;
      await persist(uid, arr);
      emit({ type: 'failed', conversationId: q.conversation_id, clientId: q.client_id });
    }
  }
  return sent;
}

let flushing: Promise<number> | null = null;
let again = false;

// Sends everything waiting, one item at a time. Safe to call often.
export function flushMediaOutbox(uid: string): Promise<number> {
  if (flushing) {
    again = true;
    return flushing;
  }
  flushing = (async () => {
    let total = 0;
    do {
      again = false;
      total += await run(uid);
    } while (again);
    return total;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
