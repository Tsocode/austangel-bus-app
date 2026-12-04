import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text } from 'react-native';

import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';
import { auth } from '@/services/firebase';

export function SignOutButton() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) return;
    const shouldSignOut = Platform.OS === 'web'
      ? globalThis.confirm('Sign out of Austangel?')
      : await new Promise<boolean>((resolve) => {
          Alert.alert('Sign out?', 'You will need to sign in again to use Austangel.', [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Sign out', style: 'destructive', onPress: () => resolve(true) },
          ], { cancelable: true, onDismiss: () => resolve(false) });
        });
    if (!shouldSignOut) return;
    setIsSigningOut(true);
    try {
      await signOut(auth);
      router.replace('/(auth)/login');
    } catch (error) {
      Alert.alert('Could not sign out', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <Pressable
      onPress={handleSignOut}
      disabled={isSigningOut}
      accessibilityRole="button"
      style={[styles.button, { borderColor: colorScheme === 'dark' ? '#7f1d1d' : '#fecaca' }]}>
      {isSigningOut ? <ActivityIndicator color="#dc2626" /> : <Text style={styles.text}>Sign out</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { marginTop: 18, minHeight: 48, borderWidth: 1, borderRadius: Layout.radius.control, alignItems: 'center', justifyContent: 'center' },
  text: { color: '#dc2626', fontSize: 15, fontWeight: '700' },
});
