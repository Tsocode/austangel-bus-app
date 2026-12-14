import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

const sections = [
  {
    title: 'Who may use Austangel',
    body: 'Accounts are intended for adults. Children must not create accounts or use the app independently. Parents or guardians may enter child information only when authorized. Drivers, attendants, and administrators may use role-specific features only when authorized by the operator or participating school.',
  },
  {
    title: 'School transportation',
    body: 'Authorized users may see school routes, assigned rosters, trip status, check-ins, and driver location or speed according to their role and assignments. Driver location sharing requires an active trip, foreground app use, location permission, GPS, and network access. Location can be delayed or unavailable. Austangel is not an emergency service or a replacement for school supervision or driver judgment.',
  },
  {
    title: 'Travel and vehicle preferences',
    body: 'Travel users can plan pickup and drop-off places and view fare estimates. A pinned or saved place is a location preference; it does not confirm a ride. Vehicle model preferences are subject to driver confirmation and availability. New in-app ride requests and online payments are currently paused.',
  },
  {
    title: 'Contact and location',
    body: 'Austangel does not provide in-app chat. Available contact actions open the device phone, SMS, WhatsApp, or email app; those providers handle the communication. Users may deny or revoke location permission. Current-location and tracking features will then be unavailable, but searching or pinning a place does not require device location access.',
  },
  {
    title: 'Account deletion and data',
    body: 'Account deletion is available in Settings and requires recent password verification. Active trips must be finished or cancelled first, and administrator access must be transferred. Some attendance, trip, payment-provider, or legally required records may be retained or de-identified. No automatic retention schedule is currently configured. See the Privacy Notice for details.',
  },
  {
    title: 'Operator and support',
    body: 'CAC Public Search shows AUSTANGEL NIGERIA LIMITED (RC 496600), active. The owner provides the registered address as House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104; verify it against the company extract and confirm the postcode for this premises. The owner confirmed a support mailbox receipt/reply test. Nigeria and the United States are planned storefronts; applicable jurisdictions, school agreements, and final service terms require review.',
  },
];

export default function TermsScreen() {
  const scheme = useColorScheme() ?? 'light';
  const theme = Colors[scheme];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedView style={[styles.header, { backgroundColor: theme.surface }]}>
          <ThemedText type="title">Terms of service</ThemedText>
          <Text style={{ color: theme.icon }}>Austangel · owner and legal review draft</Text>
        </ThemedView>
        <ThemedView style={[styles.draft, { backgroundColor: theme.surfaceMuted, borderColor: '#b45309' }]}>
          <Text style={{ color: theme.text, lineHeight: 21 }}>
            Draft only. These terms are not approved for publication or use as a binding agreement. CAC Public Search shows AUSTANGEL NIGERIA LIMITED (RC 496600), active. The owner provides its registered address as House B4, Carlton Gate, Chevron Drive, Lekki, Lagos, Nigeria 106104; verify against the company extract and confirm the postcode for this premises. Nigeria and United States storefronts are planned. Confirm child-data safeguards, school agreements, and applicable legal terms with the owner and qualified counsel first.
          </Text>
        </ThemedView>
        {sections.map((section) => (
          <ThemedView key={section.title} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ThemedText type="subtitle">{section.title}</ThemedText>
            <Text style={{ color: theme.text, lineHeight: 22 }}>{section.body}</Text>
          </ThemedView>
        ))}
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
});
