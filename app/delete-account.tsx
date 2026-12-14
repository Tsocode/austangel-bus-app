import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ContactActions } from '@/components/contact/ContactActions';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function DeleteAccountScreen() {
  const scheme = useColorScheme() ?? 'light';
  const theme = Colors[scheme];
  const extra = Constants.expoConfig?.extra ?? {};
  const supportEmail = typeof extra.expoPublicSupportEmail === 'string' ? extra.expoPublicSupportEmail : '';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="title">Delete your Austangel account</ThemedText>
          <Text style={{ color: theme.icon, lineHeight: 21 }}>
            Draft guidance: the operator must confirm support monitoring and the external deletion process before publication.
          </Text>
        </ThemedView>
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="subtitle">Delete in the app</ThemedText>
          <Text style={{ color: theme.text, lineHeight: 22 }}>
            Sign in to Austangel, open Settings, expand Account, and select Continue to account deletion.
            Enter your account password and select Permanently delete. Finish or cancel active trips first.
            Administrators must arrange an access transfer before deleting their accounts.
          </Text>
        </ThemedView>
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="subtitle">Need help or cannot access the app?</ThemedText>
          <Text style={{ color: theme.text, lineHeight: 22 }}>
            You may contact Austangel support to ask about account deletion. Include the email associated with your
            account, but never send your password or verification codes. The support mailbox and identity-verification
            and deletion-request process have not yet been confirmed; a request does not automatically delete your account.
          </Text>
          <ContactActions email={supportEmail} tint={theme.tint} textColor={theme.text} mutedColor={theme.icon} />
        </ThemedView>
        <ThemedView style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ThemedText type="subtitle">What happens to your data</ThemedText>
          <Text style={{ color: theme.text, lineHeight: 22 }}>
            Successful in-app deletion removes your sign-in, profile, nested child and preference records, saved pickup,
            driver profiles, and completed passenger booking records, and removes account links from buses and routes.
            Check-in events may be retained after identifying details, coordinates, and notes are removed. Completed
            school trips or another passenger&apos;s travel records may remain with your identity detached. Providers
            may retain records or backups. Retention periods and backup deletion timelines are not yet confirmed.
          </Text>
          <Link href="/privacy" style={{ color: theme.tint, textDecorationLine: 'underline' }}>
            Read the privacy notice
          </Link>
        </ThemedView>
        <View>
          <Text style={{ color: theme.icon, lineHeight: 21 }}>
            Do not enter real student data until the operator and school establish the required safeguards.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', padding: 18, gap: 14 },
  card: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 8 },
});
