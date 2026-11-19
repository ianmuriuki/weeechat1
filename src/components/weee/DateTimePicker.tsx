import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useWeee } from '../../theme/weee';
import { font } from '../../theme/type';
import { Chip } from './WeeeSheet';

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function Stepper({ label, value, onUp, onDown }: { label: string; value: string; onUp: () => void; onDown: () => void }) {
  const { w } = useWeee();
  const btn = { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: w.ink + '14' } as const;
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={'More ' + label} onPress={onUp} hitSlop={6} style={btn}>
        <Text style={{ color: w.ink, fontSize: 20, fontFamily: font.semibold }}>+</Text>
      </Pressable>
      <Text accessibilityLabel={label + ' ' + value} style={{ color: w.ink, fontSize: 28, lineHeight: 32, fontFamily: font.semibold, fontVariant: ['tabular-nums'], minWidth: 48, textAlign: 'center' }}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={'Less ' + label} onPress={onDown} hitSlop={6} style={btn}>
        <Text style={{ color: w.ink, fontSize: 20, fontFamily: font.semibold }}>{'−'}</Text>
      </Pressable>
    </View>
  );
}

// A calendar and a time of day. day is yyyy-mm-dd, time is HH:MM in 24 hour form. minDay is the first day that can be picked.
export function DateTimePicker({ day, time, minDay, onChange }: { day: string; time: string; minDay: string; onChange: (day: string, time: string) => void }) {
  const { w } = useWeee();
  const sel = parseKey(day);
  const min = parseKey(minDay);
  const [view, setView] = useState(() => new Date(sel.getFullYear(), sel.getMonth(), 1));
  useEffect(() => {
    setView(new Date(sel.getFullYear(), sel.getMonth(), 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const lead = (view.getDay() + 6) % 7;
  const total = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const canGoBack = view.getFullYear() * 12 + view.getMonth() > min.getFullYear() * 12 + min.getMonth();

  const [hh, mm] = time.split(':').map(Number);
  const pm = hh >= 12;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const setTime = (h: number, m: number) => onChange(day, pad(((h % 24) + 24) % 24) + ':' + pad(((m % 60) + 60) % 60));
  const hourStep = (dir: number) => setTime(Math.floor(hh / 12) * 12 + ((((hh % 12) + dir) % 12) + 12) % 12, mm);
  const preset = (h: number, m: number) => setTime(h, m);

  const today = new Date();
  const todayKey = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const tomorrowKey = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  const toSat = (6 - today.getDay() + 7) % 7;
  const weekendKey = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + toSat));
  const pick = (k: string) => onChange(k < minDay ? minDay : k, time);

  const summary = sel.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' at ' + h12 + ':' + pad(mm) + ' ' + (pm ? 'PM' : 'AM');

  return (
    <View style={{ gap: 14 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: w.ink, fontSize: 15, fontFamily: font.semibold }}>{summary}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Today" active={day === todayKey} onPress={() => pick(todayKey)} />
        <Chip label="Tomorrow" active={day === tomorrowKey} onPress={() => pick(tomorrowKey)} />
        <Chip label="This weekend" active={day === weekendKey && day !== todayKey && day !== tomorrowKey} onPress={() => pick(weekendKey)} />
      </View>

      <View style={{ borderRadius: 22, padding: 12, backgroundColor: w.ink + '0d' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" disabled={!canGoBack} onPress={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} hitSlop={8} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', opacity: canGoBack ? 1 : 0.3 }}>
            <Text style={{ color: w.ink, fontSize: 24, fontFamily: font.semibold }}>{'‹'}</Text>
          </Pressable>
          <Text accessibilityRole="header" style={{ color: w.ink, fontSize: 16, fontFamily: font.semibold }}>{view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} hitSlop={8} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: w.ink, fontSize: 24, fontFamily: font.semibold }}>{'›'}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {DOW.map((d, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', color: w.ink + '99', fontSize: 12, fontFamily: font.medium, paddingBottom: 4 }}>{d}</Text>
          ))}
        </View>
        {weeks.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row' }}>
            {row.map((n, ci) => {
              if (n == null) return <View key={ci} style={{ flex: 1, height: 42 }} />;
              const k = keyOf(new Date(view.getFullYear(), view.getMonth(), n));
              const disabled = k < minDay;
              const selected = k === day;
              return (
                <Pressable
                  key={ci}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled }}
                  accessibilityLabel={new Date(view.getFullYear(), view.getMonth(), n).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                  disabled={disabled}
                  onPress={() => onChange(k, time)}
                  style={{ flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? w.ink : 'transparent', borderWidth: k === todayKey && !selected ? 1.5 : 0, borderColor: w.ink + '66' }}>
                    <Text style={{ color: selected ? w.paper : w.ink, opacity: disabled ? 0.3 : 1, fontSize: 15, fontFamily: selected ? font.semibold : font.regular }}>{n}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Stepper label="hour" value={String(h12)} onUp={() => hourStep(1)} onDown={() => hourStep(-1)} />
        <Text style={{ color: w.ink, fontSize: 28, fontFamily: font.semibold }}>:</Text>
        <Stepper label="minutes" value={pad(mm)} onUp={() => setTime(hh, mm + 5)} onDown={() => setTime(hh, mm - 5)} />
        <View style={{ gap: 8, marginLeft: 6 }}>
          <Chip label="AM" active={!pm} onPress={() => pm && setTime(hh - 12, mm)} />
          <Chip label="PM" active={pm} onPress={() => !pm && setTime(hh + 12, mm)} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        <Chip label="9:00 AM" active={hh === 9 && mm === 0} onPress={() => preset(9, 0)} />
        <Chip label="2:00 PM" active={hh === 14 && mm === 0} onPress={() => preset(14, 0)} />
        <Chip label="7:00 PM" active={hh === 19 && mm === 0} onPress={() => preset(19, 0)} />
      </View>
    </View>
  );
}
