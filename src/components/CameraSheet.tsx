import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../hooks/useTheme';
import { Icon, type IconName } from '../lib/icons';
import { space, fontSize, radius } from '../theme/tokens';
import { font } from '../theme/type';

// What the camera button offers: take a photo now, or choose photos that are already on the phone.
export function CameraSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (source: 'camera' | 'gallery') => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const row = (source: 'camera' | 'gallery', icon: IconName, title: string, hint: string) => (
    <Pressable accessibilityRole="button" onPress={() => onPick(source)} style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[4], borderRadius: radius.lg, backgroundColor: pressed ? c.surfaceSubtle : 'transparent' })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary }}>
        <Icon name={icon} size={22} color={c.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: fontSize.body, fontFamily: font.semibold }}>{title}</Text>
        <Text style={{ color: c.textSecondary, fontSize: fontSize.label, fontFamily: font.regular }}>{hint}</Text>
      </View>
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: c.scrim, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ paddingTop: space[3], paddingHorizontal: space[2], paddingBottom: insets.bottom + space[3], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: c.surface }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: space[2], backgroundColor: c.divider }} />
          {row('camera', 'camera', 'Camera', 'Take a photo now')}
          {row('gallery', 'gallery', 'Gallery', 'Choose photos from your phone')}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
