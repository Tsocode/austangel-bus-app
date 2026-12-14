import Constants from 'expo-constants';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';

import { ContactActions } from '@/components/contact/ContactActions';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

const sections = [
  {
    title: 'Information used',
    body: 'Depending on your role, Austangel processes your email, profile and role details, phone number or profile photo if supplied, and a driver license number when supplied for driver verification. Parent-managed child data may include names, guardian IDs, bus assignments, photos, and notes. The app also processes school trip and check-in records, saved pickup and searched or pinned places, and foreground driver GPS and GPS-derived speed during an active trip. School bus speed is intended for assigned drivers and admins; travel speed is intended for that trip’s passenger and driver. Firebase Authentication handles passwords; Austangel does not store them in the profile.',
  },
  {
    title: 'How it is used and shared',
    body: 'Information supports sign-in, role and bus access, school rosters, trip coordination, attendance records, route planning, authorized live-location viewing, and support. Online travel booking and payments are currently paused. Older booking records may remain. Firebase and Google Cloud provide authentication, databases, and server functions. Depending on the app build, map, place-search, and routing requests may go to OpenStreetMap/OpenFreeMap, Photon, OSRM, or Google Maps. Stripe handles payment data only when payment features are enabled. The app source currently includes no advertising, analytics, or crash-reporting SDK. There is no in-app chat; contact actions open the device’s phone, SMS, WhatsApp, or email app, whose provider handles the communication.',
  },
  {
    title: 'Location',
    body: 'Driver tracking is foreground-only and requires an active trip, an open app, location permission, and network access. The app does not currently upload GPS in the background or queue it offline. Choosing a searched or pinned place does not require device location permission. Live location, speed, trip, and check-in data have no automatic expiry configured; a latest location may remain in Firebase until replaced or deleted.',
  },
  {
    title: 'Children and school records',
    body: 'Accounts are intended for adults; children must not create accounts. An adult may enter child names, guardian IDs, bus assignments, photos, and notes. The app does not currently verify a parent’s identity or record a specific parental-consent event. Do not enter real student data until the operator and participating school establish and document appropriate notices, consent or authorization, access, correction, and retention processes.',
  },
  {
    title: 'Delete your account',
    body: 'Open Settings → Account → Delete account. Recent password verification is required and active trips must first be finished or cancelled. Administrator accounts must first transfer admin access. Deletion removes your Firebase sign-in, profile and nested preferences/child entries, saved pickup, driver profile/current location, and completed passenger booking records. Your bus/route links are removed. Check-in records may remain as de-identified attendance events; completed school trip records or another passenger’s travel record may remain with your identity detached. Payment providers may retain their own records. No fixed retention period or automatic cleanup schedule is currently configured.',
  },
];

export default function PrivacyScreen() {
  const router = useRouter();
  const scheme = useColorScheme() ?? 'light';
  const theme = Colors[scheme];
  const extra = Constants.expoConfig?.extra ?? {};
  const supportEmail = typeof extra.expoPublicSupportEmail === 'string' ? extra.expoPublicSupportEmail : '';
  const supportPhone = typeof extra.expoPublicSupportPhone === 'string' ? extra.expoPublicSupportPhone : '';
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedView style={[styles.header, { backgroundColor: theme.surface }]}>
          <ThemedText type="title">Privacy notice</ThemedText>
          <Text style={{ color: theme.icon }}>Austangel · draft updated December 2, 2026</Text>
        </ThemedView>
        <View style={[styles.draft, { borderColor: '#b45309', backgroundColor: theme.surfaceMuted }]}>
          <Text style={{ color: theme.text, lineHeight: 21 }}>
            Draft only. CAC Public Search shows AUSTANGEL NIGERIA LIMITED (RC 496600), active. The owner provides the registered address as House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104; verify it against the company extract and confirm the postcode for this premises before publication. The support mailbox has passed an owner-reported receipt/reply test. Define child-data authority and retention, assess international data transfers, and obtain legal review before publishing. Do not enter real student data until the operator and school have approved the safeguards.
          </Text>
        </View>
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="subtitle">Operator and contact</ThemedText>
          <Text style={{ color: theme.text, lineHeight: 22 }}>AUSTANGEL NIGERIA LIMITED (RC 496600; active in CAC Public Search). Registered address provided by the owner: House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104; confirm against the company extract and verify the postcode for this premises before publication.</Text>
          <ContactActions
            phoneNumber={supportPhone}
            email={supportEmail}
            tint={theme.tint}
            textColor={theme.text}
            mutedColor={theme.icon}
          />
          {!supportPhone ? <Text style={{ color: theme.icon, lineHeight: 20 }}>Support is currently available by email; no support phone is configured.</Text> : null}
        </ThemedView>
        {sections.map((section) => (
          <ThemedView key={section.title} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ThemedText type="subtitle">{section.title}</ThemedText>
            <Text style={{ color: theme.text, lineHeight: 22 }}>{section.body}</Text>
          </ThemedView>
        ))}
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="subtitle">Nigeria and United States availability</ThemedText>
          <Text style={{ color: theme.text, lineHeight: 22 }}>
            The operator is based in Nigeria and plans to offer the app in Nigeria and the United States. Firebase/Google Cloud and map providers may process data outside Nigeria; the exact regions, recipients, transfer safeguards, legal bases, retention periods, and privacy-request process must be confirmed before this notice is published. Store availability does not by itself satisfy applicable privacy requirements.
          </Text>
        </ThemedView>
        <Text style={{ color: theme.icon, lineHeight: 21 }}>
          This notice remains a draft. See the full PRIVACY_POLICY.md draft for provider details and remaining release requirements.
        </Text>
        <Link href="/delete-account" style={{ color: theme.tint, textDecorationLine: 'underline', fontWeight: '600' }}>
          Account deletion guidance
        </Link>
        <Pressable onPress={() => router.push('/terms')} accessibilityRole="link" style={styles.legalLink}>
          <Text style={{ color: theme.tint, textDecorationLine: 'underline', fontWeight: '600' }}>Read the terms of service</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', padding: 18, gap: 14 },
  header: { padding: 18, borderRadius: 16, gap: 6 },
  draft: { borderWidth: 1, borderRadius: 12, padding: 14 },
  card: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 8 },
  legalLink: { alignSelf: 'flex-start', paddingVertical: 8 },
});
