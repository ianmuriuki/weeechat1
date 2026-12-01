import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key || url.startsWith('PASTE') || key.startsWith('PASTE')) {
  throw new Error('Supabase env vars missing. Fill in .env, then restart with: npx expo start --clear');
}

// Web static rendering runs on a server with no window, so skip storage there.
const isServer = Platform.OS === 'web' && typeof window === 'undefined';

const NET_TIMEOUT_MS = 12000;
const friendlyFetch: typeof fetch = async (input, init) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  // Uploads and downloads can legitimately take long, so only short API calls get a timeout.
  const long = target.includes('/storage/v1/') || target.includes('/functions/v1/');
  const ctrl = new AbortController();
  const timer = long ? null : setTimeout(() => ctrl.abort(), NET_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener('abort', () => ctrl.abort());
  }
  try {
    return await fetch(input, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (outer?.aborted) throw e;
    const err = new Error('No internet connection. Connect and try again.');
    err.name = 'OfflineError';
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const supabase = createClient(url, key, {
  auth: {
    storage: isServer ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: !isServer,
    detectSessionInUrl: Platform.OS === 'web',
  },
  global: { fetch: friendlyFetch },
});

// On phones, pause token refresh when the app is in the background.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
