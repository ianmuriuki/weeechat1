import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { supabase } from './supabase';
import type { MediaRow } from './media';

const BUCKET = 'chat_media';
const VIDEO_DIR = (FileSystem.documentDirectory ?? '') + 'videos/';
const extOf = (name: string, fallback: string) => (name.split('.').pop() ?? fallback).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || fallback;

export function videoPath(m: MediaRow) {
  return VIDEO_DIR + m.id + '.' + extOf(m.name, 'mp4');
}

export async function localVideo(m: MediaRow): Promise<string | null> {
  try {
    const info = await FileSystem.getInfoAsync(videoPath(m));
    return info.exists ? videoPath(m) : null;
  } catch {
    return null;
  }
}

async function fetchTo(m: MediaRow, target: string, onProgress?: (fraction: number) => void) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(m.storage_path, 3600);
  if (error || !data) throw error ?? new Error('No URL');
  const part = target + '.part';
  await FileSystem.deleteAsync(part, { idempotent: true });
  const task = FileSystem.createDownloadResumable(data.signedUrl, part, {}, (p) => {
    if (onProgress && p.totalBytesExpectedToWrite > 0) onProgress(p.totalBytesWritten / p.totalBytesExpectedToWrite);
  });
  const res = await task.downloadAsync();
  if (!res || res.status !== 200) {
    await FileSystem.deleteAsync(part, { idempotent: true });
    throw new Error('Download failed');
  }
  await FileSystem.deleteAsync(target, { idempotent: true });
  await FileSystem.moveAsync({ from: part, to: target });
  return target;
}

// A received video is kept inside the app so it plays without downloading again.
export async function downloadVideo(m: MediaRow, onProgress: (fraction: number) => void): Promise<string> {
  await FileSystem.makeDirectoryAsync(VIDEO_DIR, { intermediates: true }).catch(() => {});
  return fetchTo(m, videoPath(m), onProgress);
}

export async function saveLocalToGallery(uri: string): Promise<void> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) throw new Error('Allow Weeez to save to your gallery in phone settings.');
  await MediaLibrary.saveToLibraryAsync(uri);
}

// Downloads in the background and puts the file in the gallery, like WhatsApp.
export async function downloadToGallery(m: MediaRow, onProgress?: (fraction: number) => void): Promise<void> {
  const local = m.kind === 'video' ? await localVideo(m) : null;
  if (local) {
    await saveLocalToGallery(local);
    return;
  }
  const tmp = (FileSystem.cacheDirectory ?? '') + 'save-' + m.id + '.' + extOf(m.name, m.kind === 'video' ? 'mp4' : 'jpg');
  try {
    await fetchTo(m, tmp, onProgress);
    await saveLocalToGallery(tmp);
  } finally {
    await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => {});
  }
}
