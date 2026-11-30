import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors } from '@/constants/Colors';
import { TRAVEL_BOOKING_ENABLED, TRAVEL_BOOKING_PAUSED_MESSAGE } from '@/constants/travelBooking';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function WebPaymentScreen() {
  const theme = Colors[useColorScheme() ?? 'light'];
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <MaterialIcons name="credit-card-off" size={48} color={theme.icon} />
      <Text style={[styles.title, { color: theme.text }]}>Payments temporarily unavailable</Text>
      <Text style={[styles.message, { color: theme.icon }]}>
        {TRAVEL_BOOKING_ENABLED ? 'Payments are not available on the web.' : TRAVEL_BOOKING_PAUSED_MESSAGE}
      </Text>
      <Text style={[styles.message, { color: theme.icon }]}>If you have already paid, contact support before cancelling your trip.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 26, fontWeight: '800', marginBottom: 20 },
  message: { textAlign: 'center', lineHeight: 20, marginTop: 12 },
});
