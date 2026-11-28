import { View } from 'react-native';
import { Image } from 'expo-image';
import { useSignedUrl } from '../lib/media';

// Small preview of the photo, GIF or sticker being replied to.
export function QuoteThumb({ path, size = 52 }: { path: string; size?: number }) {
  const direct = path.startsWith('http');
  const signed = useSignedUrl(direct ? null : path);
  const uri = direct ? path : signed;
  return (
    <View style={{ width: size, height: size, backgroundColor: 'rgba(0,0,0,0.15)' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" /> : null}
    </View>
  );
}
