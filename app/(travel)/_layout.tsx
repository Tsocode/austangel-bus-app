import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@react-navigation/native';
import { Tabs, useRouter } from 'expo-router';
import { Pressable, Platform, Text, useWindowDimensions, type ViewStyle } from 'react-native';

import { HapticTab } from '@/components/HapticTab';
import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';

const TRAVEL_TABS = [
  { name: 'index', label: 'Home', icon: 'home' as const },
  { name: 'book-appointment', label: 'Book', icon: 'directions-car' as const },
  { name: 'monitor-trip', label: 'Trips', icon: 'location-on' as const },
  { name: 'preferences', label: 'Settings', icon: 'settings' as const },
];

const HIDDEN_ROUTES = [
  'pickup-location',
  'trip-monitor',
  'payment',
  'payment-success',
];

export default function TravelLayout() {
  const router = useRouter();
  const theme = useTheme();
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= Layout.desktopBreakpoint;

  return (
    <Tabs
      screenOptions={{
        animation: 'fade',
        headerShown: true,
        headerStyle: { backgroundColor: theme.colors.card },
        headerTintColor: theme.colors.primary,
        headerTitleStyle: { fontWeight: '600', fontSize: 18, color: theme.colors.text },
        headerShadowVisible: false,
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/(auth)/select-service')}
            accessibilityRole="button"
            accessibilityLabel="Switch service"
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, maxWidth: 150 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: theme.colors.primary, fontSize: 14, fontWeight: '700' }}>Switch service</Text>
          </Pressable>
        ),
        tabBarPosition: isWideWeb ? 'left' : 'bottom',
        tabBarVariant: isWideWeb ? 'material' : 'uikit',
        tabBarActiveTintColor: palette.tint,
        tabBarInactiveTintColor: palette.tabIconDefault,
        tabBarLabelPosition: isWideWeb ? 'beside-icon' : 'below-icon',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarButton: HapticTab as any,
        sceneStyle: { backgroundColor: palette.background },
        tabBarStyle: Platform.select<ViewStyle>({
          ios: { backgroundColor: palette.surface, borderTopColor: palette.border, paddingTop: 6 },
          android: { backgroundColor: palette.surface, borderTopColor: palette.border, elevation: 10 },
          web: isWideWeb
            ? { width: 232, backgroundColor: palette.surface, borderRightColor: palette.border, borderRightWidth: 1, borderTopWidth: 0, paddingTop: 18 }
            : { backgroundColor: palette.surface, borderTopColor: palette.border, borderTopWidth: 1, paddingTop: 6 },
        }),
      }}>
      {TRAVEL_TABS.map(({ name, label, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: label,
            headerShown: name !== 'index',
            tabBarIcon: ({ color }) => (
              <MaterialIcons name={icon} size={isWideWeb ? 22 : 24} color={typeof color === 'string' ? color : palette.tint} />
            ),
          }}
        />
      ))}
      {HIDDEN_ROUTES.map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ href: null, ...(name === 'pickup-location' ? { title: 'My pickup point' } : {}) }}
        />
      ))}
    </Tabs>
  );
}
