import 'dotenv/config';

export default ({ config }) => {
  const legacyMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  const androidMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY || legacyMapsKey;
  const iosMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY || legacyMapsKey;
  const webMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY;
  const useGoogleMaps = process.env.EXPO_PUBLIC_MAPS_PROVIDER === 'google';
  const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'austangel2004@gmail.com';

  return {
    ...config,
    name: 'Austangel',
    owner: 'austangelapps-team',
    slug: 'austangelapp',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'austangel',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    ios: {
      bundleIdentifier: 'com.tsocode.austangel',
      supportsTablet: true,
    },
    android: {
      package: 'com.tsocode.austangel',
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: '#102128',
      },
    },
    web: {
      bundler: 'metro',
      output: 'static',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      'expo-router',
      ['expo-location', {
        locationWhenInUsePermission: 'Austangel uses your location while the app is open to plan routes and share active driver locations with authorized users.',
      }],
      ['@stripe/stripe-react-native', {}],
      ['@maplibre/maplibre-react-native', {}],
      ...(useGoogleMaps && (androidMapsKey || iosMapsKey)
        ? [['react-native-maps', {
            ...(androidMapsKey ? { androidGoogleMapsApiKey: androidMapsKey } : {}),
            ...(iosMapsKey ? { iosGoogleMapsApiKey: iosMapsKey } : {}),
          }]]
        : []),
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#102128',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      ...config.extra,
      eas: {
        projectId: 'b21bf538-ad6e-417d-bc69-45747b9c9bfc',
      },
      expoPublicFirebaseApiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
      expoPublicFirebaseAuthDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      expoPublicFirebaseProjectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      expoPublicFirebaseStorageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
      expoPublicFirebaseMessagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      expoPublicFirebaseAppId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
      expoPublicSupportEmail: supportEmail,
      expoPublicSupportPhone: process.env.EXPO_PUBLIC_SUPPORT_PHONE,
      expoPublicGoogleMapsAndroidApiKey: useGoogleMaps ? androidMapsKey : undefined,
      expoPublicGoogleMapsIosApiKey: useGoogleMaps ? iosMapsKey : undefined,
      expoPublicGoogleMapsWebApiKey: useGoogleMaps ? webMapsKey : undefined,
      expoPublicGoogleMapsLegacyApiKey: useGoogleMaps ? legacyMapsKey : undefined,
      expoPublicGooglePlacesApiKey: useGoogleMaps ? process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY : undefined,
      expoPublicMapboxToken: useGoogleMaps ? process.env.EXPO_PUBLIC_MAPBOX_TOKEN : undefined,
    },
  };
};
