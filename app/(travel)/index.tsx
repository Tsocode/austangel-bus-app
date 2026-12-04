import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SupportContactCard } from '@/components/contact/SupportContactCard';
import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { TRAVEL_BOOKING_ENABLED } from '@/constants/travelBooking';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useAuthContext } from '@/providers/AuthProvider';
import { subscribeToDriverTrips, subscribeToUserTrips } from '@/services/firebase-travel';
import { TravelTrip } from '@/models/travel-trip';

export default function TravelDashboard() {
  const router = useRouter();
  const { profile } = useAuthContext();
  const [tripSnapshot, setTripSnapshot] = useState<{ userId: string; trips: TravelTrip[] } | null>(null);
  const [tripsErrorFor, setTripsErrorFor] = useState<string | null>(null);
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= Layout.desktopBreakpoint;
  const isDriver = profile?.travelRole === 'driver' ||
    (profile?.role === 'driver' && profile.primaryService === 'travel');

  useEffect(() => {
    if (!profile?.id) return;
    const onTrips = (trips: TravelTrip[]) => {
      setTripsErrorFor((current) => current === profile.id ? null : current);
      setTripSnapshot({ userId: profile.id, trips });
    };
    const onError = (error: Error) => {
      console.warn('Could not load travel dashboard trips:', error);
      setTripsErrorFor(profile.id);
    };
    const unsubscribe = isDriver
      ? subscribeToDriverTrips(profile.id, onTrips, onError)
      : subscribeToUserTrips(profile.id, onTrips, onError);
    return unsubscribe;
  }, [profile?.id, isDriver]);

  const travelTrips = profile?.id && tripSnapshot?.userId === profile.id ? tripSnapshot.trips : null;
  const tripsUnavailable = tripsErrorFor === profile?.id;
  const completedCount = travelTrips?.filter((trip) => trip.status === 'completed').length;
  const completedLabel = !profile?.id
    ? 'Unavailable'
    : tripsUnavailable
    ? 'Unavailable'
    : travelTrips === null
      ? 'Loading…'
      : travelTrips.length === 0
        ? 'No trips'
        : String(completedCount ?? 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={[styles.content, isWideWeb && styles.webContent]}>
        <View style={[styles.header, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
          <Text style={[styles.eyebrow, { color: theme.tint }]}>AUSTANGEL TRAVEL</Text>
          <Text style={[styles.greeting, { color: theme.text }]}>Welcome back, {profile?.firstName || 'Guest'}</Text>
          <Text style={[styles.subtitle, { color: theme.icon }]}>Plan a ride or follow an active trip.</Text>
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>What would you like to do?</Text>
        <View style={[styles.actionsContainer, isWideWeb && styles.webActions]}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border, width: isWideWeb ? '48.5%' : '100%' }]}
            onPress={() => router.navigate('/(travel)/pickup-location')}
            activeOpacity={0.8}
            accessibilityRole="button">
            <View style={[styles.iconContainer, { backgroundColor: theme.surfaceMuted }]}>
              <MaterialIcons name="place" size={30} color={theme.tint} />
            </View>
            <View style={styles.buttonContent}>
              <Text style={[styles.buttonTitle, { color: theme.text }]}>Set pickup point</Text>
              <Text style={[styles.buttonSubtitle, { color: theme.icon }]}>Save a common pickup location or choose a pin.</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={theme.icon} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border, width: isWideWeb ? '48.5%' : '100%' }]}
            onPress={() => router.navigate('/(travel)/book-appointment')}
            activeOpacity={0.8}
            accessibilityRole="button">
            <View style={[styles.iconContainer, { backgroundColor: theme.surfaceMuted }]}>
              <MaterialIcons name="directions-car" size={30} color={theme.tint} />
            </View>
            <View style={styles.buttonContent}>
              <Text style={[styles.buttonTitle, { color: theme.text }]}>Book a ride</Text>
              <Text style={[styles.buttonSubtitle, { color: theme.icon }]}>Choose a destination and schedule.</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={theme.icon} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: theme.surface, borderColor: theme.border, width: isWideWeb ? '48.5%' : '100%' }]}
            onPress={() => router.navigate('/(travel)/monitor-trip')}
            activeOpacity={0.8}
            accessibilityRole="button">
            <View style={[styles.iconContainer, { backgroundColor: theme.surfaceMuted }]}>
              <MaterialIcons name="location-on" size={30} color="#188B63" />
            </View>
            <View style={styles.buttonContent}>
              <Text style={[styles.buttonTitle, { color: theme.text }]}>Monitor a trip</Text>
              <Text style={[styles.buttonSubtitle, { color: theme.icon }]}>View live details for your trips.</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={theme.icon} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Your travel</Text>
        <View style={styles.infoCardsContainer}>
          <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialIcons name="check-circle" size={23} color={theme.tint} />
            <Text style={[styles.infoCardLabel, { color: theme.icon }]}>Completed</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.infoCardValue, { color: theme.text }]}>{completedLabel}</Text>
          </View>
          <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialIcons name="star" size={23} color="#D99A21" />
            <Text style={[styles.infoCardLabel, { color: theme.icon }]}>Rating</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.infoCardValue, { color: theme.text }]}>Not rated</Text>
          </View>
          <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialIcons name="account-balance-wallet" size={23} color="#188B63" />
            <Text style={[styles.infoCardLabel, { color: theme.icon }]}>Wallet</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.infoCardValue, { color: theme.text }]}>Unavailable</Text>
          </View>
        </View>

        <View style={[styles.aboutSection, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.aboutTitle, { color: theme.text }]}>Travel made simpler</Text>
          <Text style={[styles.aboutText, { color: theme.icon }]}>
            {TRAVEL_BOOKING_ENABLED
              ? 'Book a ride, follow your trip, and pay securely through the app.'
              : 'You can plan a route and get a fare estimate. Ride requests and payments are currently turned off.'}
          </Text>
        </View>
        <SupportContactCard
          backgroundColor={theme.surface}
          borderColor={theme.border}
          textColor={theme.text}
          mutedColor={theme.icon}
          tint={theme.tint}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    width: '100%',
    alignSelf: 'center',
    maxWidth: Layout.pageWidth,
    paddingHorizontal: Layout.pageGutter,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 14,
  },
  webContent: { paddingTop: 44, paddingBottom: 56 },
  header: { borderWidth: 1, borderRadius: Layout.radius.panel, padding: 24, gap: 6, marginBottom: 8 },
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  greeting: { fontSize: 30, fontWeight: '700', lineHeight: 38 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginTop: 4 },
  actionsContainer: { gap: 12 },
  webActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionButton: {
    minHeight: 104,
    borderRadius: Layout.radius.card,
    borderWidth: 1,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconContainer: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  buttonContent: { flex: 1, gap: 4 },
  buttonTitle: { fontSize: 16, fontWeight: '700' },
  buttonSubtitle: { fontSize: 13, lineHeight: 19 },
  infoCardsContainer: { flexDirection: 'row', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' },
  infoCard: { flex: 1, minWidth: 0, minHeight: 128, borderRadius: Layout.radius.card, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 14, alignItems: 'center', justifyContent: 'flex-start', gap: 7 },
  infoCardLabel: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  infoCardValue: { width: '100%', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  aboutSection: { borderRadius: Layout.radius.card, borderWidth: 1, padding: 18, gap: 6, marginTop: 6 },
  aboutTitle: { fontSize: 15, fontWeight: '700' },
  aboutText: { fontSize: 14, lineHeight: 21 },
});
