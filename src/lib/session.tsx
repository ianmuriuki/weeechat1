import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type OwnProfile = { display_name: string; avatar_path: string | null; status: 'pending' | 'approved' | 'rejected'; is_admin: boolean };
type Ctx = { session: Session | null; profile: OwnProfile | null; loading: boolean; needsProfile: boolean; refreshProfile: () => Promise<void> };

const STORE_KEY = 'sb-' + new URL(process.env.EXPO_PUBLIC_SUPABASE_URL as string).hostname.split('.')[0] + '-auth-token';

const SessionContext = createContext<Ctx>({ session: null, profile: null, loading: true, needsProfile: false, refreshProfile: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  // undefined means not loaded yet, null means the profile could not be read.
  const [profile, setProfile] = useState<OwnProfile | null | undefined>(undefined);
  const uid = session?.user.id;
  const offlineSession = useRef(false);

  useEffect(() => {
    // With no internet and an old login token, getSession cannot refresh it and answers "no session".
    // The saved login is still valid, so open the app with it and refresh the token once we are online.
    async function saved(): Promise<Session | null> {
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        if (!raw) return null;
        const s = JSON.parse(raw);
        return s && s.user && s.refresh_token ? (s as Session) : null;
      } catch {
        return null;
      }
    }
    // getSession can wait on the network. Never let it hold the splash screen for more than 4 seconds.
    const slow = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
    Promise.race([supabase.auth.getSession(), slow])
      .then(async (res) => {
        if (!res) {
          const s = await saved();
          if (s) {
            offlineSession.current = true;
            setSession(s);
            setSessionLoading(false);
            return;
          }
          const late = await supabase.auth.getSession();
          setSession(late.data.session);
          setSessionLoading(false);
          return;
        }
        const { data, error } = res;
        let s = data.session;
        if (!s && error) {
          s = await saved();
          offlineSession.current = !!s;
        }
        setSession(s);
        setSessionLoading(false);
      })
      .catch(async () => {
        const s = await saved();
        offlineSession.current = !!s;
        setSession(s);
        setSessionLoading(false);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      // Only a real sign out clears the login. A failed refresh while offline must not.
      if (!s && e !== 'SIGNED_OUT') return;
      if (s) offlineSession.current = false;
      setSession(s);
      if (!s) setProfile(null);
    });
    const retry = setInterval(() => {
      if (!offlineSession.current) return;
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (data.session) {
            offlineSession.current = false;
            setSession(data.session);
          }
        })
        .catch(() => {});
    }, 10000);
    return () => {
      clearInterval(retry);
      sub.subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!uid) {
      setProfile(null);
      return;
    }
    // A failed read is retried, and the last good profile is kept on the phone, so a bad connection
    // never turns an admin into a normal member.
    const storeKey = 'weeez.profile.' + uid;
    // Show the saved profile at once so the app opens without waiting for the network.
    let hadCache = false;
    try {
      const cachedRaw = await AsyncStorage.getItem(storeKey);
      if (cachedRaw) {
        setProfile(JSON.parse(cachedRaw) as OwnProfile);
        hadCache = true;
      }
    } catch {}
    let data: unknown = null;
    let failed = true;
    for (let attempt = 0; attempt < 3 && failed; attempt++) {
      const res = await supabase.from('profiles').select('display_name, avatar_path, status, is_admin').eq('id', uid).maybeSingle();
      if (!res.error) {
        data = res.data;
        failed = false;
      } else if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
    }
    if (failed) {
      if (hadCache) return;
      try {
        const saved = await AsyncStorage.getItem(storeKey);
        if (saved) {
          setProfile(JSON.parse(saved) as OwnProfile);
          return;
        }
      } catch {}
      setProfile(null);
      return;
    }
    if (data) {
      try {
        await AsyncStorage.setItem(storeKey, JSON.stringify(data));
      } catch {}
    }
    setProfile((data as OwnProfile | null) ?? null);
  }, [uid]);

  // If the profile could not be read at all, try again when the app comes back to the front.
  const profileRef = useRef<OwnProfile | null | undefined>(undefined);
  profileRef.current = profile;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && uid && profileRef.current === null) void refreshProfile();
    });
    return () => sub.remove();
  }, [uid, refreshProfile]);

  useEffect(() => {
    if (!uid) return;
    void Promise.resolve().then(() => {
      setProfile(undefined);
      return refreshProfile();
    });
  }, [uid, refreshProfile]);

  const loading = sessionLoading || (!!session && profile === undefined);
  // A profile we cannot read never locks you out.
  const needsProfile = !!session && profile?.status === 'approved' && !profile.display_name.trim();

  return <SessionContext.Provider value={{ session, profile: profile ?? null, loading, needsProfile, refreshProfile }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
