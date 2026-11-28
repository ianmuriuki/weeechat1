import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../lib/icons';
import { font } from '../theme/type';

// A profile photo at full size on black, like WhatsApp. Back arrow or the phone back button closes it.
export function AvatarViewer({ url, name, onClose }: { url: string | null; name: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={!!url} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ height: 56 + insets.top, paddingTop: insets.top, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, zIndex: 2 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={onClose} hitSlop={8} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="arrowLeft" size={24} color="#fff" />
          </Pressable>
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 18, fontFamily: font.semibold }}>{name}</Text>
        </View>
        <Pressable accessibilityLabel="Profile photo" onPress={onClose} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {url ? <Image source={{ uri: url }} style={{ width, height: Math.min(width, height - 120) + 0 }} contentFit="contain" /> : null}
        </Pressable>
      </View>
    </Modal>
  );
}
