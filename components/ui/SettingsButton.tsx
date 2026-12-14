import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Colors } from '@/constants/Colors';
import { minimumTouchTarget } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';

export function SettingsButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const pathname = usePathname();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  if (pathname === '/settings' || pathname === '/preferences') return null;

  return (
    <Pressable style={[styles.switchButton, { backgroundColor: theme.surface, borderColor: theme.border }, style]} onPress={() => router.push('/(auth)/select-service')} accessibilityRole="button" accessibilityLabel="Switch service" hitSlop={8}>
      <MaterialIcons name="swap-horiz" size={17} color={theme.tint} /><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: theme.tint, fontSize: 12, fontWeight: '700', marginLeft: 4 }}>Switch</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switchButton: { alignSelf: 'flex-end', minHeight: minimumTouchTarget, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
});
