import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../hooks/useTheme';
import { Icon, type IconName } from '../lib/icons';
import { font } from '../theme/type';

export type SheetAction = { label: string; icon?: IconName; danger?: boolean; run?: () => void };
export type SheetState = { title: string; message?: string; actions: SheetAction[]; cancelLabel?: string };

// The one bottom sheet used for choices and short notices, in place of the phone's plain dialog.
export function ActionSheet({ sheet, onClose }: { sheet: SheetState | null; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (!sheet) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: c.scrim, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8, paddingBottom: insets.bottom + 8 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.divider, marginBottom: 10 }} />
          <View style={{ paddingHorizontal: 24, paddingBottom: 10 }}>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 18, fontFamily: font.semibold }}>{sheet.title}</Text>
            {sheet.message ? <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20, fontFamily: font.regular, marginTop: 4 }}>{sheet.message}</Text> : null}
          </View>
          {sheet.actions.map((a) => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                a.run?.();
              }}
              style={({ pressed }) => ({ height: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: pressed ? c.hover : 'transparent' })}
            >
              {a.icon ? <Icon name={a.icon} color={a.danger ? c.danger : c.textSecondary} /> : null}
              <Text style={{ color: a.danger ? c.danger : c.text, fontSize: 16, fontFamily: font.regular }}>{a.label}</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => ({ height: 56, marginHorizontal: 16, marginTop: 4, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.hover : c.divider })}
          >
            <Text style={{ color: c.primary, fontSize: 16, fontFamily: font.semibold }}>{sheet.cancelLabel ?? 'Cancel'}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
