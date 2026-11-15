import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

const COOLDOWN_MS = 5 * 60 * 1000;
const SETTLE_MS = 20 * 1000;

// Looks for a published update when the app opens and every time you come back to it.
// If one is found within a few seconds of you arriving it is applied at once. If it arrives later it is kept
// ready and applied the next time you come back, so the app never restarts while you are typing.
export function useAppUpdates() {
  const last = useRef(0);
  const ready = useRef(false);
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let activeSince = Date.now();
    const arrive = async () => {
      activeSince = Date.now();
      try {
        if (ready.current) {
          await Updates.reloadAsync();
          return;
        }
        if (Date.now() - last.current < COOLDOWN_MS) return;
        last.current = Date.now();
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) return;
        await Updates.fetchUpdateAsync();
        if (Date.now() - activeSince < SETTLE_MS) await Updates.reloadAsync();
        else ready.current = true;
      } catch {
        // No network or no update server: the app keeps running the version it has.
      }
    };
    void arrive();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void arrive();
    });
    return () => sub.remove();
  }, []);
}
