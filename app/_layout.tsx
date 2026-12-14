import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { signOut } from 'firebase/auth';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Alert, Button, LogBox, Text, View, Platform } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { AppearanceProvider } from '@/providers/AppearanceProvider';
import { AuthProvider, useAuthContext } from '@/providers/AuthProvider';
import { UnitProvider } from '@/providers/UnitProvider';
import { Colors } from '@/constants/Colors';
import { auth } from '@/services/firebase';
import { isPublicLegalRoute, isPublicUnauthenticatedRoute } from '@/utils/navigation';

// This notice only reflects the device's Accessibility > Motion setting.
LogBox.ignoreLogs(['[Reanimated] Reduced motion setting is enabled on this device']);

// Only import react-native-reanimated on native platforms
// On web, Reanimated animations are not supported
if (Platform.OS !== 'web') {
  try {
    require('react-native-reanimated');
  } catch {
    console.debug('Reanimated not available');
  }
}

function RootNavigation() {
  const { status, primaryService, reloadProfile } = useAuthContext();
  const colorScheme = useColorScheme() ?? 'light';
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading' || status === 'profile-error') {
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';
    const inTabsGroup = segments[0] === '(tabs)';
    const inTravelGroup = segments[0] === '(travel)';
    const routeSegments = segments as string[];
    const currentScreen = routeSegments[1];
    const isPublicRoute = isPublicUnauthenticatedRoute(routeSegments, Platform.OS === 'web' ? 'web' : 'native');

    if (status === 'unauthorized' && (inTabsGroup || inTravelGroup)) {
      router.replace('/(auth)/login');
      return;
    }

    // If user hasn't selected a service yet and is not in auth flow, go to service selector
    if (!primaryService && !inAuthGroup && !isPublicRoute) {
      router.replace('/(auth)/select-service');
      return;
    }

    // If user is in auth group, let them continue through auth flow
    if (inAuthGroup) {
      // User selected service but not logged in yet, let login screen handle it
      if (status !== 'authorized' && currentScreen !== 'select-service') {
        return; // Stay on current auth screen (login)
      }

      // User is authorized, navigate to appropriate dashboard (but only if not already there)
      if (status === 'authorized') {
        if (currentScreen === 'select-service') return;
        if (primaryService === 'school') {
          router.replace('/(tabs)');
        } else {
          router.replace('/(travel)');
        }
      }

      // User not authorized and trying to access dashboard, redirect to select-service
      if (status !== 'authorized' && !primaryService && currentScreen !== 'select-service') {
        router.replace('/(auth)/select-service');
      }
      return;
    }

    // Public disclosures remain open for both signed-out
    // visitors and signed-in users rather than redirecting to a service dashboard.
    if (isPublicLegalRoute(routeSegments)) return;

    // User is authorized and in tabs or travel group, let them navigate freely
    if (status === 'authorized' && (inTabsGroup || inTravelGroup)) {
      return;
    }

    // User is authorized but not in auth/tabs/travel, redirect to appropriate dashboard
    if (status === 'authorized') {
      if (primaryService === 'school') {
        router.replace('/(tabs)');
      } else {
        router.replace('/(travel)');
      }
    }
  }, [status, primaryService, segments, router]);

  const isPublicPage = isPublicUnauthenticatedRoute(
    segments as string[],
    Platform.OS === 'web' ? 'web' : 'native'
  );
  if (status === 'loading' && !isPublicPage) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors[colorScheme].background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (status === 'profile-error' && !isPublicPage) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: Colors[colorScheme].background }}>
        <Text accessibilityRole="alert" style={{ color: Colors[colorScheme].text, textAlign: 'center' }}>
          We could not load your account profile. Check your connection and try again. If the problem continues, contact support.
        </Text>
        <Button title="Try again" onPress={() => void reloadProfile()} />
        <Button title="Sign out" onPress={() => {
          void signOut(auth).catch((error: unknown) => {
            Alert.alert('Could not sign out', error instanceof Error ? error.message : 'Please try again.');
          });
        }} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(travel)" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="delete-account" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  if (!loaded) {
    return null;
  }

  return (
    <AppearanceProvider>
      <AuthProvider>
        <UnitProvider>
          <ThemedApp />
        </UnitProvider>
      </AuthProvider>
    </AppearanceProvider>
  );
}

function ThemedApp() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const baseTheme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = useMemo(() => ({
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: palette.tint,
      background: palette.background,
      card: palette.surface,
      text: palette.text,
      border: palette.border,
      notification: palette.accent,
    },
  }), [baseTheme, palette]);
  return (
    <ThemeProvider value={navigationTheme}>
      <RootNavigation />
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
