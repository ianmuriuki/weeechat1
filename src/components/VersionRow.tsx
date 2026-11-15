import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import * as Updates from 'expo-updates';
import { describeTray } from '../lib/push';

// Shows which version is running. Tap to look for an update now. Hold to see what the notification tray holds.
export function VersionRow({ version, note }: { version: string; note: any }) {
  const [msg, setMsg] = useState('');
  const id = Updates.updateId ? Updates.updateId.slice(0, 8) : 'built in';
  const created = Updates.createdAt;
  const when = created ? created.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + created.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

  async function check() {
    if (__DEV__ || !Updates.isEnabled) {
      setMsg('Updates are off in this build.');
      return;
    }
    setMsg('Checking');
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        setMsg('You have the latest version.');
        return;
      }
      setMsg('Downloading');
      await Updates.fetchUpdateAsync();
      setMsg('Restarting');
      await Updates.reloadAsync();
    } catch {
      setMsg("Couldn't check. Check your connection.");
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Check for updates"
      onPress={check}
      onLongPress={async () => Alert.alert('Notifications in the tray', await describeTray())}
    >
      <Text style={note}>{'Version ' + version + '. Update ' + id + (when ? ', ' + when : '')}</Text>
      <Text style={note}>{msg || 'Tap to check for updates'}</Text>
    </Pressable>
  );
}
