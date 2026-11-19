import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// dayKey is yyyy-mm-dd. Returns '' until the question is known.
export function useQuestionOfDay(dayKey: string): string {
  const [q, setQ] = useState('');
  useEffect(() => {
    let alive = true;
    const storeKey = 'weeez.qotd.' + dayKey;
    setQ('');
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(storeKey);
        if (saved && alive) setQ(saved);
      } catch {}
      try {
        const { data, error } = await supabase.rpc('wee_question_for', { p_day: dayKey });
        if (!error && typeof data === 'string' && data) {
          if (alive) setQ(data);
          try { await AsyncStorage.setItem(storeKey, data); } catch {}
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, [dayKey]);
  return q;
}
