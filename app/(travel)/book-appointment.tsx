import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@react-navigation/native';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { TravelBookingInput, TravelFareQuote } from '@/models/travel-trip';
import { TRAVEL_VEHICLE_MODELS, TravelVehicleModel } from '@/constants/travelVehicles';
import { createTripRequest, quoteTravelFare } from '@/services/firebase-travel';
import { LocationAutocomplete, PlaceResult } from '@/components/LocationAutocomplete';
import { SupportContactCard } from '@/components/contact/SupportContactCard';
import { Layout } from '@/constants/Layout';
import { TRAVEL_BOOKING_ENABLED, TRAVEL_BOOKING_PAUSED_MESSAGE } from '@/constants/travelBooking';
import { useDistanceUnit } from '@/providers/UnitProvider';
import { useAuthContext } from '@/providers/AuthProvider';
import { getSavedPickupLocation } from '@/services/firestore/savedPickup';
import { formatDistance } from '@/utils/units';
import { SafeAreaView } from 'react-native-safe-area-context';

let FreeMap: any = null;
if (Platform.OS !== 'web') {
  try {
    FreeMap = require('@/components/maps/FreeMap').default;
  } catch (error) {
    console.warn('Pickup map could not be loaded:', error);
  }
}

export default function BookAppointmentScreen() {
  const router = useRouter();
  const { unit } = useDistanceUnit();
  const { profile } = useAuthContext();
  const theme = useTheme();
  const primaryColor = typeof theme.colors.primary === 'string' ? theme.colors.primary : '#0a7ea4';
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= Layout.desktopBreakpoint;
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [pickupPlace, setPickupPlace] = useState<PlaceResult | null>(null);
  const [dropoffPlace, setDropoffPlace] = useState<PlaceResult | null>(null);
  const [pickupMapCenter, setPickupMapCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pinnedPickup, setPinnedPickup] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pickupMapVisible, setPickupMapVisible] = useState(false);
  const [savingPickupPin, setSavingPickupPin] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [passengerCount, setPassengerCount] = useState('1');
  const [vehicleModel, setVehicleModel] = useState<TravelVehicleModel>('no_preference');
  const [booking, setBooking] = useState<TravelBookingInput | null>(null);
  const [quote, setQuote] = useState<TravelFareQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadSavedPickup = async () => {
      if (!profile?.id) return;
      try {
        const saved = await getSavedPickupLocation(profile.id);
        if (!active || !saved) return;
        setPickup((current) => current || saved.address);
        setPickupPlace((current) => current || {
          latitude: saved.latitude,
          longitude: saved.longitude,
          address: saved.address,
          title: 'Saved pickup',
        });
      } catch (error) {
        console.warn('Could not load saved pickup for booking:', error);
      }
    };
    void loadSavedPickup();
    return () => { active = false; };
  }, [profile?.id]);

  const updateInput = (update: () => void) => {
    update();
    setBooking(null);
    setQuote(null);
    setErrorMessage(null);
  };

  const openPickupMap = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Pickup pin on web', 'Search for a pickup address on web. Map pin selection is available in the mobile app.');
      return;
    }
    if (!FreeMap) {
      Alert.alert('Map unavailable', 'The pickup map could not be opened. Search for a pickup address instead.');
      return;
    }

    let center = pickupPlace && Number.isFinite(pickupPlace.latitude) && Number.isFinite(pickupPlace.longitude)
      ? { latitude: pickupPlace.latitude, longitude: pickupPlace.longitude }
      : null;
    if (!center) {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Location permission needed', 'Allow location access to center the pickup map, or search for a pickup address first.');
          return;
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        center = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      } catch (error) {
        Alert.alert('Location unavailable', error instanceof Error ? error.message : 'Search for a pickup address, then open the map again.');
        return;
      }
    }

    setPickupMapCenter(center);
    setPinnedPickup(pickupPlace ? center : null);
    setPickupMapVisible(true);
  };

  const confirmPickupPin = async () => {
    if (!pinnedPickup) return;
    setSavingPickupPin(true);
    let address = '';
    try {
      const results = await Location.reverseGeocodeAsync(pinnedPickup);
      const result = results[0];
      address = result
        ? [result.name, result.street, result.city, result.region, result.country].filter(Boolean).join(', ')
        : '';
    } catch (error) {
      console.warn('Could not resolve pinned pickup address:', error);
    } finally {
      setSavingPickupPin(false);
    }
    const label = address || `Pinned pickup (${pinnedPickup.latitude.toFixed(5)}, ${pinnedPickup.longitude.toFixed(5)})`;
    const place: PlaceResult = { latitude: pinnedPickup.latitude, longitude: pinnedPickup.longitude, address: label, title: 'Pinned pickup' };
    updateInput(() => {
      setPickup(label);
      setPickupPlace(place);
    });
    setPickupMapVisible(false);
  };

  const buildBookingInput = async (): Promise<TravelBookingInput> => {
    const cleanPickup = pickup.trim();
    const cleanDropoff = dropoff.trim();
    const count = Number(passengerCount);
    if (cleanPickup.length < 3 || cleanDropoff.length < 3) {
      throw new Error('Enter a pickup and dropoff address.');
    }
    if (!Number.isInteger(count) || count < 1 || count > 8) {
      throw new Error('Passenger count must be between 1 and 8.');
    }
    const scheduledTime = new Date(`${date.trim()} ${time.trim()}`).getTime();
    if (!date.trim() || !time.trim() || !Number.isFinite(scheduledTime) || scheduledTime < Date.now() - 60_000) {
      throw new Error('Enter a valid future date and time.');
    }

    const [pickupResult, dropoffResult] = await Promise.all([
      pickupPlace ? Promise.resolve([{ latitude: pickupPlace.latitude, longitude: pickupPlace.longitude }]) : Location.geocodeAsync(cleanPickup),
      dropoffPlace ? Promise.resolve([{ latitude: dropoffPlace.latitude, longitude: dropoffPlace.longitude }]) : Location.geocodeAsync(cleanDropoff),
    ]);
    if (!pickupResult.length || !dropoffResult.length) {
      throw new Error('We could not find one of those addresses. Check the spelling and try again.');
    }
    return {
          pickupLocation: {
        latitude: pickupResult[0].latitude,
        longitude: pickupResult[0].longitude,
            address: pickupPlace?.address ?? cleanPickup,
      },
      dropoffLocation: {
        latitude: dropoffResult[0].latitude,
        longitude: dropoffResult[0].longitude,
            address: dropoffPlace?.address ?? cleanDropoff,
      },
      passengers: count,
      // Sent only as a compatibility baseline for the currently deployed
      // fare-quote callable; it is not shown as a ride option.
      serviceClass: 'standard',
      vehicleModel,
      scheduledTime,
    };
  };

  const handleQuote = async () => {
    setLoadingQuote(true);
    setErrorMessage(null);
    try {
      const nextBooking = await buildBookingInput();
      const nextQuote = await quoteTravelFare(nextBooking);
      setBooking(nextBooking);
      setQuote(nextQuote);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not calculate the fare.';
      setErrorMessage(message);
      Alert.alert('Fare quote unavailable', message);
    } finally {
      setLoadingQuote(false);
    }
  };

  const handleContinueToPayment = async () => {
    if (!TRAVEL_BOOKING_ENABLED) {
      setErrorMessage(TRAVEL_BOOKING_PAUSED_MESSAGE);
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const bookingInput = booking ?? await buildBookingInput();
      if (!quote) {
        const nextQuote = await quoteTravelFare(bookingInput);
        setBooking(bookingInput);
        setQuote(nextQuote);
      }
      // The callable recalculates the fare from server-side pricing before it
      // creates the pending trip. The client quote is display-only.
      const created = await createTripRequest(bookingInput);
      router.push({ pathname: '/(travel)/payment', params: { tripId: created.tripId } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not create the booking.';
      setErrorMessage(message);
      Alert.alert('Booking failed', message);
    } finally {
      setSubmitting(false);
    }
  };

  const formatFare = (value: TravelFareQuote) => new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: value.currency.toUpperCase(),
  }).format(value.amountCents / 100);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.select({ ios: 'padding', android: undefined })}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Modal visible={pickupMapVisible} animationType="slide" onRequestClose={() => setPickupMapVisible(false)}>
          <SafeAreaView style={[styles.mapPicker, { backgroundColor: theme.colors.background }]}>
            <View style={styles.mapPickerHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.mapPickerTitle, { color: theme.colors.text }]}>Pin your pickup point</Text>
                <Text style={[styles.mapPickerHint, { color: theme.colors.text }]}>Tap the map where the driver should meet you.</Text>
              </View>
              <Pressable onPress={() => setPickupMapVisible(false)} accessibilityRole="button" accessibilityLabel="Close pickup map">
                <MaterialIcons name="close" size={26} color={primaryColor} />
              </Pressable>
            </View>
            {FreeMap && pickupMapCenter ? (
              <FreeMap
                style={styles.pickupMap}
                center={pickupMapCenter}
                zoomDelta={0.012}
                points={pinnedPickup ? [{ id: 'pickup', coordinate: pinnedPickup, title: 'Pickup point', color: '#16a34a' }] : []}
                onPress={setPinnedPickup}
              />
            ) : (
              <View style={[styles.pickupMap, styles.mapFallback]}>
                <Text style={[styles.mapPickerHint, { color: theme.colors.text }]}>Map unavailable. Search for a pickup address instead.</Text>
              </View>
            )}
            <Text style={[styles.pinCoordinates, { color: theme.colors.text }]}>
              {pinnedPickup
                ? `Selected: ${pinnedPickup.latitude.toFixed(5)}, ${pinnedPickup.longitude.toFixed(5)}`
                : 'No point selected yet. Tap the map to drop a pin.'}
            </Text>
            <View style={styles.mapPickerActions}>
              <TouchableOpacity style={[styles.mapPickerButton, { borderColor: theme.colors.border }]} onPress={() => setPickupMapVisible(false)}>
                <Text style={[styles.mapPickerButtonText, { color: theme.colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mapPickerButton, { backgroundColor: primaryColor, borderColor: primaryColor, opacity: !pinnedPickup || savingPickupPin ? 0.6 : 1 }]}
                onPress={() => void confirmPickupPin()}
                disabled={!pinnedPickup || savingPickupPin}>
                {savingPickupPin ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmPickupText}>Use this pickup</Text>}
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
        <ScrollView contentContainerStyle={[styles.content, isWideWeb && styles.webContent]} keyboardShouldPersistTaps="handled">
          <LocationAutocomplete label="Pickup location" labelColor={theme.dark ? '#5de0d2' : '#0f766e'} resultsLayout="inline" maxResults={4} placeholder="Search pickup address" value={pickup} onChangeText={(value) => { updateInput(() => { setPickup(value); setPickupPlace(null); }); }} onSelect={(place) => { setPickupPlace(place); setPickup(place.address); updateInput(() => {}); }} />
          {Platform.OS !== 'web' ? (
            <TouchableOpacity accessibilityRole="button" style={[styles.pinPickupButton, { borderColor: primaryColor }]} onPress={() => void openPickupMap()}>
              <MaterialIcons name="location-pin" size={20} color={primaryColor} />
              <Text style={[styles.pinPickupButtonText, { color: primaryColor }]}>{pickupPlace ? 'Adjust pickup pin' : 'Pin pickup on map'}</Text>
            </TouchableOpacity>
          ) : null}
          <LocationAutocomplete label="Dropoff location" labelColor={theme.dark ? '#5de0d2' : '#0f766e'} resultsLayout="inline" maxResults={4} placeholder="Search destination address" value={dropoff} onChangeText={(value) => { updateInput(() => { setDropoff(value); setDropoffPlace(null); }); }} onSelect={(place) => { setDropoffPlace(place); setDropoff(place.address); updateInput(() => {}); }} />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field label="Date" icon="calendar-today" value={date} placeholder="MM/DD/YYYY" onChangeText={(value) => updateInput(() => setDate(value))} theme={theme} primaryColor={primaryColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Time" icon="access-time" value={time} placeholder="HH:MM AM/PM" onChangeText={(value) => updateInput(() => setTime(value))} theme={theme} primaryColor={primaryColor} />
            </View>
          </View>

          <Field label="Passengers" icon="people" value={passengerCount} placeholder="1" keyboardType="number-pad" onChangeText={(value) => updateInput(() => setPassengerCount(value))} theme={theme} primaryColor={primaryColor} />

          <Text style={[styles.label, { color: theme.colors.text }]}>Car model preference</Text>
          <Text style={[styles.vehicleNote, { color: theme.colors.text }]}>Illustrations only. The driver confirms availability; estimates do not yet vary by model.</Text>
          <View style={styles.vehicleOptions}>
            {TRAVEL_VEHICLE_MODELS.filter((item) => item.id === 'no_preference').map((item) => (
              <TouchableOpacity
                key={item.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: vehicleModel === item.id }}
                style={[styles.noPreferenceCard, { borderColor: vehicleModel === item.id ? primaryColor : theme.colors.border, backgroundColor: vehicleModel === item.id ? theme.colors.background : theme.colors.card }]}
                onPress={() => updateInput(() => setVehicleModel(item.id))}>
                <MaterialIcons name="directions-car" size={20} color={primaryColor} />
                <Text style={[styles.noPreferenceText, { color: theme.colors.text }]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
            <View style={styles.vehicleCards}>
              {TRAVEL_VEHICLE_MODELS.filter((item) => item.id !== 'no_preference').map((item) => (
                <TouchableOpacity
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: vehicleModel === item.id }}
                  style={[styles.vehicleCard, { borderColor: vehicleModel === item.id ? primaryColor : theme.colors.border, backgroundColor: vehicleModel === item.id ? theme.colors.background : theme.colors.card }]}
                  onPress={() => updateInput(() => setVehicleModel(item.id))}>
                  {item.image ? <Image source={item.image} style={styles.vehicleImage} resizeMode="contain" accessibilityLabel={`Illustration of ${item.label}`} /> : null}
                  <Text style={[styles.className, { color: theme.colors.text }]}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={[styles.quoteCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderWidth: 1 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quoteLabel, { color: theme.colors.text }]}>Estimated fare</Text>
              <Text style={[styles.quoteAmount, { color: primaryColor }]}>
                {quote ? formatFare(quote) : 'Calculate to see price'}
              </Text>
              {quote ? <Text style={[styles.quoteDistance, { color: theme.colors.text }]}>
                Estimated route: {formatDistance(quote.estimatedRoadKm * 1000, unit)}
              </Text> : null}
            </View>
            <TouchableOpacity style={[styles.quoteButton, { backgroundColor: primaryColor }]} onPress={handleQuote} disabled={loadingQuote || submitting}>
              {loadingQuote ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Get quote</Text>}
            </TouchableOpacity>
          </View>

          {errorMessage ? <Text accessibilityRole="alert" style={styles.errorText}>{errorMessage}</Text> : null}

          {!TRAVEL_BOOKING_ENABLED ? <Text style={{ color: theme.colors.text }} accessibilityRole="alert">{TRAVEL_BOOKING_PAUSED_MESSAGE}</Text> : null}
          {!TRAVEL_BOOKING_ENABLED ? <SupportContactCard
            backgroundColor={typeof theme.colors.card === 'string' ? theme.colors.card : '#172d35'}
            borderColor={typeof theme.colors.border === 'string' ? theme.colors.border : '#29434b'}
            textColor={typeof theme.colors.text === 'string' ? theme.colors.text : '#e9f2f3'}
            mutedColor={typeof theme.colors.text === 'string' ? theme.colors.text : '#b7c8cc'}
            tint={primaryColor}
          /> : null}
          <TouchableOpacity style={[styles.continueButton, { backgroundColor: primaryColor, opacity: submitting || !TRAVEL_BOOKING_ENABLED ? 0.7 : 1 }]} onPress={handleContinueToPayment} disabled={submitting || loadingQuote || !TRAVEL_BOOKING_ENABLED}>
            {submitting ? <ActivityIndicator color="#fff" /> : <>
              <Text style={styles.buttonText}>{TRAVEL_BOOKING_ENABLED ? 'Continue to secure payment' : 'Booking temporarily unavailable'}</Text>
              <MaterialIcons name="arrow-forward" size={18} color="#fff" />
            </>}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label, icon, value, placeholder, onChangeText, theme, primaryColor, keyboardType,
}: {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  theme: ReturnType<typeof useTheme>;
  primaryColor: string;
  keyboardType?: 'default' | 'number-pad';
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text>
      <View style={[styles.inputContainer, { borderColor: theme.colors.border, backgroundColor: theme.colors.card }]}>
        <MaterialIcons name={icon} size={19} color={primaryColor} />
        <TextInput
          style={[styles.input, { color: theme.colors.text }]}
          value={value}
          placeholder={placeholder}
          placeholderTextColor="#9ca3af"
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          autoCapitalize="words"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', maxWidth: 760, paddingHorizontal: Layout.pageGutter, paddingTop: 20, paddingBottom: 36, gap: 8 },
  webContent: { paddingTop: 36, paddingBottom: 52 },
  field: { marginBottom: 16, flex: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 7 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 10, height: 48, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 14 },
  row: { flexDirection: 'row', gap: 12 },
  vehicleOptions: { gap: 8, marginBottom: 18 },
  noPreferenceCard: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12 },
  noPreferenceText: { fontSize: 13, fontWeight: '600' },
  vehicleCards: { flexDirection: 'row', gap: 10 },
  vehicleCard: { flex: 1, minWidth: 0, minHeight: 150, borderWidth: 1.5, borderRadius: 12, padding: 8, justifyContent: 'space-between' },
  vehicleImage: { width: '100%', height: 98 },
  className: { minHeight: 40, fontSize: 12, lineHeight: 16, fontWeight: '700', textAlign: 'center', textAlignVertical: 'center' },
  vehicleNote: { fontSize: 12, lineHeight: 18, marginTop: -10, marginBottom: 4 },
  quoteCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 16, marginBottom: 18 },
  quoteLabel: { fontSize: 12 },
  quoteAmount: { fontSize: 20, fontWeight: '700', marginTop: 4 },
  quoteDistance: { fontSize: 11, marginTop: 3 },
  quoteButton: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 8 },
  continueButton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, padding: 15, borderRadius: 10 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  errorText: { color: '#dc2626', marginBottom: 14, fontSize: 12 },
  pinPickupButton: { alignSelf: 'flex-start', minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, marginTop: 8, marginBottom: 10 },
  pinPickupButtonText: { fontSize: 14, fontWeight: '700' },
  mapPicker: { flex: 1, padding: 16, gap: 12 },
  mapPickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mapPickerTitle: { fontSize: 22, fontWeight: '700' },
  mapPickerHint: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  pickupMap: { flex: 1, minHeight: 260, borderRadius: 16, overflow: 'hidden' },
  mapFallback: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  pinCoordinates: { fontSize: 13 },
  mapPickerActions: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  mapPickerButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  mapPickerButtonText: { fontSize: 15, fontWeight: '700' },
  confirmPickupText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
