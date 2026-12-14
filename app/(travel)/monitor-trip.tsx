import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ContactActions } from '@/components/contact/ContactActions';
import { LocationAutocomplete, PlaceResult } from '@/components/LocationAutocomplete';
import {
  GOOGLE_MAPS_ANDROID_API_KEY,
  GOOGLE_MAPS_IOS_API_KEY,
  GOOGLE_MAPS_LEGACY_API_KEY,
  GOOGLE_MAPS_WEB_API_KEY,
  USE_GOOGLE_MAPS,
} from '@/constants/mapProvider';
import { useAuthContext } from '@/providers/AuthProvider';
import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useDistanceUnit } from '@/providers/UnitProvider';
import { formatSpeed } from '@/utils/units';
import { isFreshLocationTimestamp } from '@/utils/locationFreshness';
import { getFreshTravelLocation, TravelLiveLocation } from '@/utils/travelLocation';
import { TravelTrip } from '@/models/travel-trip';
import { getTravelVehicleModelLabel } from '@/constants/travelVehicles';
import {
  acceptTrip,
  cancelTrip,
  completeTrip,
  getTravelTripContact,
  startTrip,
  subscribeToAvailableTrips,
  subscribeToDriverLocation,
  subscribeToDriverTrips,
  subscribeToUserTrips,
  updateDriverLocation,
} from '@/services/firebase-travel';

let NativeMap: any = null;
let NativeMarker: any = null;
let NativePolyline: any = null;
let NativeGoogleMapsProvider: any = null;
if (Platform.OS !== 'web') {
  try {
    if (USE_GOOGLE_MAPS) {
      const maps = require('react-native-maps');
      NativeMap = maps.default; NativeMarker = maps.Marker; NativePolyline = maps.Polyline;
      NativeGoogleMapsProvider = maps.PROVIDER_GOOGLE;
    } else {
      NativeMap = require('@/components/maps/FreeMap').default;
    }
  } catch (error) {
    NativeMap = null;
    console.error('Travel map module failed to load:', error);
  }
}

const EMPTY_TRIPS: TravelTrip[] = [];

export default function MonitorTripScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const { unit } = useDistanceUnit();
  const { profile } = useAuthContext();
  const uid = profile?.id;
  const isTravelDriver = profile?.travelRole === 'driver' ||
    (profile?.role === 'driver' && profile?.primaryService === 'travel');
  const canViewTravelSpeed = isTravelDriver || profile?.travelRole === 'passenger' ||
    (profile?.role === 'passenger' && profile?.primaryService === 'travel');

  const [tripState, setTripState] = useState<{
    key: string;
    assigned?: TravelTrip[];
    available?: TravelTrip[];
    error?: string;
  } | null>(null);
  const [locations, setLocations] = useState<Record<string, TravelLiveLocation | null>>({});
  const [busyTripId, setBusyTripId] = useState<string | null>(null);
  const [contactLoadingTripId, setContactLoadingTripId] = useState<string | null>(null);
  const [tripContacts, setTripContacts] = useState<Record<string, Awaited<ReturnType<typeof getTravelTripContact>>>>({});
  const [destinationQuery, setDestinationQuery] = useState('');
  const [destination, setDestination] = useState<PlaceResult | null>(null);
  const [followLiveMap, setFollowLiveMap] = useState(true);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const mapRef = useRef<any>(null);
  const subscriptionKey = uid ? JSON.stringify([uid, isTravelDriver]) : null;
  const currentTrips = tripState?.key === subscriptionKey ? tripState : null;
  const myTrips = currentTrips?.assigned ?? EMPTY_TRIPS;
  const availableTrips = currentTrips?.available ?? EMPTY_TRIPS;
  const loadError = currentTrips?.error ?? null;
  const loading = !!uid && !loadError &&
    (!currentTrips?.assigned || (isTravelDriver && !currentTrips.available));

  useEffect(() => {
    const timer = setInterval(() => setClockNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!uid || !subscriptionKey) return;
    let active = true;
    const handleError = (error: Error) => {
      if (!active) return;
      console.error('Unable to load travel trips:', error);
      setTripState((current) => ({
        ...(current?.key === subscriptionKey ? current : { key: subscriptionKey }),
        error: error.message || 'Could not load trips.',
      }));
    };

    if (isTravelDriver) {
      const assignedUnsubscribe = subscribeToDriverTrips(uid, (trips) => {
        if (active) setTripState((current) => ({
          ...(current?.key === subscriptionKey ? current : { key: subscriptionKey }),
          assigned: trips,
        }));
      }, handleError);
      const availableUnsubscribe = subscribeToAvailableTrips((trips) => {
        if (active) setTripState((current) => ({
          ...(current?.key === subscriptionKey ? current : { key: subscriptionKey }),
          available: trips.filter((trip) => !trip.driverId),
        }));
      }, handleError);
      return () => {
        active = false;
        assignedUnsubscribe();
        availableUnsubscribe();
      };
    }

    const unsubscribe = subscribeToUserTrips(uid, (trips) => {
      if (active) setTripState({ key: subscriptionKey, assigned: trips });
    }, handleError);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid, isTravelDriver, subscriptionKey]);

  const trackableTrips = useMemo(
    () => myTrips.filter((trip) => trip.driverId && ['accepted', 'in_progress'].includes(trip.status)),
    [myTrips]
  );

  useEffect(() => {
    const unsubscribes = trackableTrips.map((trip) =>
      subscribeToDriverLocation(
        trip.driverId!,
        (location) => setLocations((current) => ({
          ...current,
          [trip.id]: location,
        })),
        (error) => console.warn(`Could not subscribe to trip ${trip.id} location:`, error)
      )
    );
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [trackableTrips]);

  const activeDriverTrip = isTravelDriver
    ? myTrips.find((trip) => trip.status === 'in_progress')
    : undefined;
  const activeDriverTripId = activeDriverTrip?.id;

  useEffect(() => {
    if (!uid || !activeDriverTripId || Platform.OS === 'web') return;

    let active = true;
    let locationSubscription: Location.LocationSubscription | null = null;
    let latestFixAt: number | null = null;

    const beginLocationUpdates = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!active) return;
        if (!permission.granted) {
          Alert.alert('Location permission needed', 'Allow location access to share your trip location with the passenger.');
          return;
        }
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
          (position) => {
            if (!active) return;
            const fix = getFreshTravelLocation({
              userId: uid,
              tripId: activeDriverTripId,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              timestamp: position.timestamp,
            }, activeDriverTripId, uid, Date.now());
            if (!fix || (latestFixAt !== null && fix.timestamp < latestFixAt &&
                isFreshLocationTimestamp(latestFixAt, Date.now(), 2 * 60_000))) {
              console.warn('Ignored stale, invalid, or out-of-order travel GPS fix.');
              return;
            }
            latestFixAt = fix.timestamp;
            const { speed, heading, accuracy } = position.coords;
            void updateDriverLocation(uid, {
              latitude: fix.latitude,
              longitude: fix.longitude,
              timestamp: fix.timestamp,
              speed: speed != null && Number.isFinite(speed) && speed >= 0 ? speed : undefined,
              bearing: heading != null && Number.isFinite(heading) && heading >= 0 && heading <= 360 ? heading : undefined,
              accuracy: accuracy != null && Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : undefined,
              tripId: activeDriverTripId,
            }).catch((error) => console.error('Failed to publish travel driver location:', error));
          }
        );
        if (active) locationSubscription = subscription;
        else subscription.remove();
      } catch (error) {
        if (!active) return;
        console.error('Could not start travel location tracking:', error);
        Alert.alert('Location unavailable', 'The driver location could not be started. Check location services and try again.');
      }
    };

    void beginLocationUpdates();
    return () => {
      active = false;
      locationSubscription?.remove();
    };
  }, [uid, activeDriverTripId]);

  const performAction = async (trip: TravelTrip, action: 'accept' | 'start' | 'complete' | 'cancel') => {
    if (!uid || busyTripId) return;
    setBusyTripId(trip.id);
    try {
      if (action === 'accept') await acceptTrip(trip.id, uid);
      if (action === 'start') await startTrip(trip.id);
      if (action === 'complete') await completeTrip(trip.id);
      if (action === 'cancel') await cancelTrip(trip.id, 'Cancelled by passenger');
    } catch (error) {
      console.error(`Travel trip ${action} failed:`, error);
      Alert.alert('Could not update trip', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusyTripId(null);
    }
  };

  const loadTripContact = async (trip: TravelTrip) => {
    setContactLoadingTripId(trip.id);
    try {
      const contact = await getTravelTripContact(trip.id);
      setTripContacts((current) => ({ ...current, [trip.id]: contact }));
      if (!contact.phoneNumber && !contact.email) {
        Alert.alert('Contact details unavailable', 'Ask the other trip participant to add a phone number or email to their profile.');
      }
    } catch (error) {
      console.error('Could not load trip contact:', error);
      Alert.alert('Could not load contact', error instanceof Error ? error.message : 'Try again when the trip is accepted.');
    } finally {
      setContactLoadingTripId(null);
    }
  };

  const statusColor = (status: string) => {
    if (status === 'completed') return '#059669';
    if (status === 'cancelled') return '#dc2626';
    if (status === 'in_progress') return '#2563eb';
    return '#d97706';
  };

  const renderTrip = (trip: TravelTrip, available = false) => {
    const rawLocation = locations[trip.id];
    const location = trip.driverId
      ? getFreshTravelLocation(rawLocation, trip.id, trip.driverId, clockNow)
      : null;
    const speed = location?.speed;
    const speedKmh = trip.status === 'in_progress' &&
      typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 &&
      isFreshLocationTimestamp(location?.timestamp, clockNow, 30_000) ? speed * 3.6 : null;
    const actionIsBusy = busyTripId === trip.id;
    const canCancel = !isTravelDriver && ['requested', 'accepted'].includes(trip.status);
    const canContact = !available && ['accepted', 'in_progress'].includes(trip.status) &&
      (isTravelDriver || typeof trip.driverId === 'string');
    const tripContact = tripContacts[trip.id];

    return (
      <View key={trip.id} style={[styles.tripCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.tripHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.route, { color: theme.text }]}>
              {trip.pickupLocation?.address ?? 'Pickup'} → {trip.dropoffLocation?.address ?? 'Dropoff'}
            </Text>
            <Text style={[styles.time, { color: theme.icon }]}>
              {trip.scheduledTime ? new Date(trip.scheduledTime).toLocaleString() : `Requested ${new Date(trip.requestedTime).toLocaleString()}`}
            </Text>
            <Text style={[styles.time, { color: theme.icon }]}>
              Car preference: {getTravelVehicleModelLabel(trip.vehicleModel)}
            </Text>
          </View>
          <Text style={[styles.status, { color: statusColor(trip.status) }]}>
            {available ? 'AVAILABLE' : trip.status.replace('_', ' ').toUpperCase()}
          </Text>
        </View>

        <View style={styles.tripMeta}>
          <Text style={[styles.metaText, { color: theme.text }]}>
            {trip.passengers ?? 1} passenger{(trip.passengers ?? 1) === 1 ? '' : 's'}
          </Text>
          <Text style={[styles.fare, { color: theme.tint }]}>
            {typeof trip.estimatedCostCents === 'number'
              ? new Intl.NumberFormat(undefined, { style: 'currency', currency: (trip.currency ?? 'usd').toUpperCase() }).format(trip.estimatedCostCents / 100)
              : 'Fare pending'}
          </Text>
        </View>

        {!isTravelDriver && trip.driverId && ['accepted', 'in_progress'].includes(trip.status) && (
          <View style={[styles.locationBox, { backgroundColor: theme.surfaceMuted }]}>
            <MaterialIcons name="location-on" size={18} color={theme.tint} />
            <Text style={[styles.locationText, { color: theme.text }]}>
              {location
                ? `Driver at ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}${location.timestamp ? ` · Updated ${new Date(location.timestamp).toLocaleTimeString()}` : ''}`
                : rawLocation
                  ? 'Driver location is unavailable or out of date.'
                  : 'Waiting for the driver’s live location…'}
            </Text>
          </View>
        )}

        {canViewTravelSpeed && speedKmh !== null && (
          <View style={[styles.locationBox, { backgroundColor: theme.surfaceMuted }]}>
            <MaterialIcons name="speed" size={18} color={theme.tint} />
            <Text style={[styles.locationText, { color: theme.text }]}>
              {isTravelDriver ? 'Your GPS speed' : 'Driver speed'} · {formatSpeed(speedKmh, unit)}
            </Text>
          </View>
        )}

        {canContact ? (
          <>
            <ActionButton
              title={`Contact ${isTravelDriver ? 'passenger' : 'driver'}`}
              icon="perm-phone-msg"
              busy={contactLoadingTripId === trip.id}
              onPress={() => void loadTripContact(trip)}
              tint={theme.tint}
            />
            {tripContact ? (
              <View style={[styles.contactBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[styles.contactName, { color: theme.text }]}>{tripContact.displayName}</Text>
                <ContactActions
                  phoneNumber={tripContact.phoneNumber}
                  email={tripContact.email}
                  tint={theme.tint}
                  textColor={theme.text}
                  mutedColor={theme.icon}
                />
              </View>
            ) : null}
          </>
        ) : null}

        {isTravelDriver && !available && trip.status === 'accepted' && (
          <>
            <View style={[styles.locationBox, { backgroundColor: theme.surfaceMuted }]}>
              <MaterialIcons name="location-pin" size={18} color="#16a34a" />
              <Text style={[styles.locationText, { color: theme.text }]}>Passenger pickup: {trip.pickupLocation?.address ?? 'See pickup pin on the map'}</Text>
            </View>
            <ActionButton title="Start trip" icon="play-arrow" busy={actionIsBusy} onPress={() => performAction(trip, 'start')} tint={theme.tint} />
          </>
        )}
        {isTravelDriver && !available && trip.status === 'in_progress' && (
          <ActionButton title="Complete trip" icon="check" busy={actionIsBusy} onPress={() => performAction(trip, 'complete')} tint="#059669" />
        )}
        {isTravelDriver && available && (
          <ActionButton title="Accept trip" icon="check" busy={actionIsBusy} onPress={() => performAction(trip, 'accept')} tint={theme.tint} />
        )}
        {canCancel && (
          <ActionButton title="Cancel trip" icon="cancel" busy={actionIsBusy} onPress={() => performAction(trip, 'cancel')} tint="#dc2626" />
        )}
      </View>
    );
  };

  const allTrips = myTrips;
  const visibleMapTrip = trackableTrips[0];
  const vehicleLocation = visibleMapTrip?.driverId
    ? getFreshTravelLocation(locations[visibleMapTrip.id], visibleMapTrip.id, visibleMapTrip.driverId, clockNow)
    : null;
  const vehicleLatitude = vehicleLocation?.latitude;
  const vehicleLongitude = vehicleLocation?.longitude;
  const driverNeedsPickup = isTravelDriver && visibleMapTrip?.status === 'accepted';
  const tripPickup = visibleMapTrip?.pickupLocation ? {
    latitude: visibleMapTrip.pickupLocation.latitude,
    longitude: visibleMapTrip.pickupLocation.longitude,
    address: visibleMapTrip.pickupLocation.address,
    title: 'Passenger pickup',
  } : null;
  const tripDropoff = visibleMapTrip?.dropoffLocation ? {
    latitude: visibleMapTrip.dropoffLocation.latitude,
    longitude: visibleMapTrip.dropoffLocation.longitude,
    address: visibleMapTrip.dropoffLocation.address,
    title: 'Trip destination',
  } : null;
  const mapDestination = destination ?? (driverNeedsPickup ? tripPickup : tripDropoff);
  const showSeparatePickupPin = !!tripPickup && (!driverNeedsPickup || !!destination);
  const mapDestinationColor = driverNeedsPickup && !destination ? '#16a34a' : '#dc2626';
  const webMapCenter = mapDestination ?? { latitude: 6.5244, longitude: 3.3792 };
  const webMapBox = `${webMapCenter.longitude - 0.03},${webMapCenter.latitude - 0.02},${webMapCenter.longitude + 0.03},${webMapCenter.latitude + 0.02}`;
  const googleWebKey = GOOGLE_MAPS_WEB_API_KEY;
  const webMapUrl = googleWebKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(googleWebKey)}&q=${encodeURIComponent(`${webMapCenter.latitude},${webMapCenter.longitude}`)}`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(webMapBox)}&layer=mapnik&marker=${webMapCenter.latitude},${webMapCenter.longitude}`;
  useEffect(() => {
    if (followLiveMap && vehicleLatitude !== undefined && vehicleLongitude !== undefined && mapRef.current) {
      mapRef.current.animateToRegion({ latitude: vehicleLatitude, longitude: vehicleLongitude,
        latitudeDelta: 0.04, longitudeDelta: 0.04 }, 350);
    }
  }, [vehicleLatitude, vehicleLongitude, followLiveMap]);
  const selectDestination = (place: PlaceResult) => {
    setDestination(place);
    setDestinationQuery(place.address);
    setFollowLiveMap(false);
    if (vehicleLocation && mapRef.current) {
      mapRef.current.fitToCoordinates([
        { latitude: vehicleLocation.latitude, longitude: vehicleLocation.longitude },
        { latitude: place.latitude, longitude: place.longitude },
      ], { edgePadding: { top: 35, right: 35, bottom: 35, left: 35 }, animated: true });
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.searchBox}>
        <LocationAutocomplete placeholder="Search destination or location" value={destinationQuery}
          onChangeText={setDestinationQuery} onSelect={selectDestination} />
        {destination ? <Text style={[styles.destinationText, { color: theme.text }]}>Destination selected · {destination.latitude.toFixed(5)}, {destination.longitude.toFixed(5)}</Text> : null}
      </View>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: theme.text }]}>{isTravelDriver ? 'Driver trips' : 'Your trips'}</Text>
          <Text style={[styles.subtitle, { color: theme.icon }]}>
            {isTravelDriver ? 'Accept and manage assigned rides' : 'Your live bookings and trip history'}
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(travel)/book-appointment')} style={[styles.bookIcon, { backgroundColor: theme.tint }]} accessibilityRole="button" accessibilityLabel="Book a ride">
          <MaterialIcons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.mapFrame}>
        {Platform.OS === 'web' ? createElement('iframe' as any, {
          title: 'Live travel trip map',
          src: webMapUrl,
          style: { width: '100%', height: '100%', border: 0 }, loading: 'lazy',
        }) : !USE_GOOGLE_MAPS && NativeMap && (vehicleLocation || mapDestination) ? <><NativeMap
          ref={mapRef}
          style={styles.map}
          center={vehicleLocation ?? mapDestination}
          zoomDelta={0.04}
          points={[
            ...(vehicleLocation ? [{ id: 'vehicle', coordinate: vehicleLocation, title: 'Live vehicle', color: theme.tint }] : []),
            ...(showSeparatePickupPin && tripPickup ? [{ id: 'pickup-pin', coordinate: tripPickup, title: 'Passenger pickup', color: '#16a34a' }] : []),
            ...(mapDestination ? [{ id: 'destination', coordinate: mapDestination, title: mapDestination.title, color: mapDestinationColor }] : []),
          ]}
          lines={vehicleLocation && mapDestination ? [{
            id: 'trip',
            coordinates: [vehicleLocation, mapDestination],
            color: '#2563eb',
            width: 4,
          }] : []}
          onPanDrag={() => setFollowLiveMap(false)}
          onMapReady={() => {
            const fitPoints = driverNeedsPickup && !destination
              ? (tripPickup ? [tripPickup] : [])
              : isTravelDriver
                ? [vehicleLocation, mapDestination].filter(Boolean) as { latitude: number; longitude: number }[]
                : [tripPickup, vehicleLocation, mapDestination].filter(Boolean) as { latitude: number; longitude: number }[];
            if (fitPoints.length > 1) mapRef.current?.fitToCoordinates(fitPoints, {
              edgePadding: { top: 35, right: 35, bottom: 35, left: 35 }, animated: false,
            });
          }}
        /><TouchableOpacity onPress={() => {
          setFollowLiveMap(true);
          if (vehicleLocation) mapRef.current?.animateToRegion({ latitude: vehicleLocation.latitude, longitude: vehicleLocation.longitude, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 350);
        }} style={[styles.followControl, { backgroundColor: theme.surface, borderColor: theme.border }]}><MaterialIcons name="my-location" size={17} color={theme.tint} /><Text style={[styles.followText, { color: theme.text }]}>{followLiveMap ? 'Following trip' : 'Follow trip'}</Text></TouchableOpacity></> : USE_GOOGLE_MAPS && NativeMap && (vehicleLocation || mapDestination) ? <><NativeMap ref={mapRef} style={styles.map}
          provider={((Platform.OS === 'ios' && (GOOGLE_MAPS_IOS_API_KEY || GOOGLE_MAPS_LEGACY_API_KEY)) ||
            (Platform.OS === 'android' && (GOOGLE_MAPS_ANDROID_API_KEY || GOOGLE_MAPS_LEGACY_API_KEY))) ? NativeGoogleMapsProvider : undefined}
          initialRegion={{
          latitude: vehicleLocation?.latitude ?? mapDestination!.latitude, longitude: vehicleLocation?.longitude ?? mapDestination!.longitude,
          latitudeDelta: 0.04, longitudeDelta: 0.04,
        }} onPanDrag={() => setFollowLiveMap(false)}>
          {vehicleLocation ? <NativeMarker coordinate={{ latitude: vehicleLocation.latitude, longitude: vehicleLocation.longitude }} title="Live vehicle" pinColor={theme.tint} /> : null}
          {showSeparatePickupPin && tripPickup ? <NativeMarker coordinate={{ latitude: tripPickup.latitude, longitude: tripPickup.longitude }} title="Passenger pickup" pinColor="#16a34a" /> : null}
          {mapDestination ? <>
            <NativeMarker coordinate={{ latitude: mapDestination.latitude, longitude: mapDestination.longitude }} title={mapDestination.title} pinColor={mapDestinationColor} />
            {vehicleLocation ? <NativePolyline coordinates={[{ latitude: vehicleLocation.latitude, longitude: vehicleLocation.longitude }, { latitude: mapDestination.latitude, longitude: mapDestination.longitude }]} strokeWidth={4} strokeColor="#2563eb" /> : null}
          </> : null}
        </NativeMap><TouchableOpacity onPress={() => {
          setFollowLiveMap(true);
          if (vehicleLocation) mapRef.current?.animateToRegion({ latitude: vehicleLocation.latitude, longitude: vehicleLocation.longitude, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 350);
        }} style={[styles.followControl, { backgroundColor: theme.surface, borderColor: theme.border }]}><MaterialIcons name="my-location" size={17} color={theme.tint} /><Text style={[styles.followText, { color: theme.text }]}>{followLiveMap ? 'Following trip' : 'Follow trip'}</Text></TouchableOpacity></> : <View style={[styles.map, styles.mapPlaceholder, { backgroundColor: theme.surfaceMuted }]}>
          <MaterialIcons name="map" size={30} color={theme.tint} />
          <Text style={[styles.mapPlaceholderText, { color: theme.text }]}>{vehicleLocation ? 'Map available on iOS and Android' : 'Live vehicle location will appear here'}</Text>
        </View>}
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 32 }} color={theme.tint} /> : null}
      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}

      {!loading && isTravelDriver && (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Available requests</Text>
          {availableTrips.length
            ? availableTrips.map((trip) => renderTrip(trip, true))
            : !loadError ? <Text style={[styles.emptyText, { color: theme.icon }]}>No available requests right now.</Text> : null}
        </>
      )}

      {!loading && <Text style={[styles.sectionTitle, { color: theme.text }]}>{isTravelDriver ? 'Your accepted trips' : 'Trip history'}</Text>}
      {!loading && !loadError && !allTrips.length ? (
        <View style={styles.emptyState}>
          <MaterialIcons name="directions-car" size={54} color={theme.icon} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No trips yet</Text>
          {!isTravelDriver && (
            <TouchableOpacity style={[styles.bookButton, { backgroundColor: theme.tint }]} onPress={() => router.push('/(travel)/book-appointment')}>
              <Text style={styles.bookButtonText}>Book a ride</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <FlatList
        data={allTrips}
        keyExtractor={(trip) => trip.id}
        renderItem={({ item }) => renderTrip(item)}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
}

function ActionButton({ title, icon, busy, onPress, tint }: {
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  busy: boolean;
  onPress: () => void;
  tint: string;
}) {
  return (
    <TouchableOpacity disabled={busy} onPress={onPress} style={[styles.actionButton, { backgroundColor: tint, opacity: busy ? 0.7 : 1 }]}>
      {busy ? <ActivityIndicator color="#fff" /> : <MaterialIcons name={icon} size={18} color="#fff" />}
      <Text style={styles.actionText}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBox: { width: '100%', maxWidth: Layout.pageWidth, alignSelf: 'center', zIndex: 20, paddingHorizontal: Layout.pageGutter, paddingTop: 16 },
  destinationText: { fontSize: 14, marginTop: 8 },
  mapFrame: { width: '96%', maxWidth: 1280, alignSelf: 'center', height: 260, marginHorizontal: 16, borderRadius: Layout.radius.card, overflow: 'hidden', marginBottom: 8 },
  map: { width: '100%', height: '100%' },
  mapPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18 },
  mapPlaceholderText: { textAlign: 'center', fontSize: 14, fontWeight: '600' },
  followControl: { position: 'absolute', top: 10, right: 10, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, borderWidth: 1, paddingHorizontal: 14, elevation: 4 },
  followText: { fontSize: 14, fontWeight: '700' },
  header: { width: '100%', maxWidth: Layout.pageWidth, alignSelf: 'center', padding: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, marginTop: 4 },
  bookIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { width: '100%', maxWidth: Layout.pageWidth, alignSelf: 'center', fontSize: 18, fontWeight: '700', paddingHorizontal: 20, marginTop: 8, marginBottom: 10 },
  list: { width: '100%', maxWidth: Layout.pageWidth, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 28 },
  tripCard: { width: '100%', alignSelf: 'center', borderWidth: 1, borderRadius: Layout.radius.card, padding: 16, marginBottom: 12 },
  tripHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  route: { flex: 1, fontSize: 14, fontWeight: '600' },
  time: { fontSize: 13, marginTop: 5 },
  status: { fontSize: 13, fontWeight: '700' },
  tripMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  metaText: { fontSize: 12 },
  fare: { fontSize: 14, fontWeight: '700' },
  locationBox: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 8, marginTop: 12 },
  locationText: { flex: 1, fontSize: 13 },
  contactBox: { borderRadius: 10, padding: 12, marginTop: 12 },
  contactName: { fontSize: 14, fontWeight: '700' },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, padding: 12, marginTop: 12 },
  actionText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  emptyState: { alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 12 },
  emptyText: { marginHorizontal: 20, marginBottom: 14, fontSize: 13 },
  bookButton: { borderRadius: 8, paddingHorizontal: 20, paddingVertical: 11, marginTop: 14 },
  bookButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  error: { color: '#dc2626', paddingHorizontal: 20, marginVertical: 8 },
});
