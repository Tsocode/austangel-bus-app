import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';

import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useAuthContext } from '@/providers/AuthProvider';
import { SettingsButton } from '@/components/ui/SettingsButton';
import { Bus } from '@/models/bus';
import { Checkin, CheckinType } from '@/models/checkin';
import { Trip } from '@/models/trip';
import { latestSchoolCheckins, schoolStudentKey } from '@/utils/schoolCheckins';
import { MULTIPLE_ACTIVE_SCHOOL_TRIPS } from '@/utils/schoolTrips';
import { isFreshLocationTimestamp } from '@/utils/locationFreshness';
import { withTimeout } from '@/utils/withTimeout';
import { subscribeWithTimeout } from '@/utils/subscribeWithTimeout';
import { formatSpeed } from '@/utils/units';
import { useDistanceUnit } from '@/providers/UnitProvider';
import { getBus, listBusesForSchoolStaff } from '@/services/firestore/buses';
import {
  BusRosterStudent,
  finishSchoolTrip,
  recordSchoolCheckin,
  startSchoolTrip,
  subscribeToBusRoster,
  subscribeToBusTrips,
  subscribeToTripCheckins,
} from '@/services/firestore/school';
import { clearEmbeddedLiveVehicleSpeed, clearLiveVehicleSpeed, updateLiveLocation, updateLiveVehicleSpeed } from '@/services/realtime/locations';

type Coordinate = { latitude: number; longitude: number };
type TripLocation = { tripId: string; coords: Coordinate; timestamp: number };
const MAX_LOCATION_AGE_MS = 2 * 60 * 1000;
const GPS_REQUEST_TIMEOUT_MS = 15_000;
const GPS_PUBLISH_TIMEOUT_MS = 15_000;

function isUsablePosition(position: Location.LocationObject): boolean {
  const { coords, timestamp } = position;
  return Number.isFinite(coords.latitude) && Math.abs(coords.latitude) <= 90 &&
    Number.isFinite(coords.longitude) && Math.abs(coords.longitude) <= 180 &&
    isFreshLocationTimestamp(timestamp, Date.now(), MAX_LOCATION_AGE_MS);
}

function getCheckinLocation(location: TripLocation | null, tripId: string): Coordinate | null {
  return location?.tripId === tripId && isFreshLocationTimestamp(location.timestamp, Date.now(), MAX_LOCATION_AGE_MS)
    ? location.coords : null;
}

export default function DriverToolsScreen() {
  const { profile, role, status } = useAuthContext();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const { unit } = useDistanceUnit();
  const [bus, setBus] = useState<Bus | null>(null);
  const [roster, setRoster] = useState<BusRosterStudent[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [checkinState, setCheckinState] = useState<{ tripId: string; items: Checkin[] } | null>(null);
  const [location, setLocation] = useState<TripLocation | null>(null);
  const [speedState, setSpeedState] = useState<{ tripId: string; speedKmh: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState('Location is shared while a school trip is active.');
  const [loadedAssignment, setLoadedAssignment] = useState<string | null>(null);
  const [isSavingCheckin, setIsSavingCheckin] = useState(false);
  const [note, setNote] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rosterReadyBusId, setRosterReadyBusId] = useState<string | null>(null);
  const [tripsReadyBusId, setTripsReadyBusId] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isSavingTrip, setIsSavingTrip] = useState(false);
  const [gpsNeedsRetry, setGpsNeedsRetry] = useState(false);
  const [gpsRetryCount, setGpsRetryCount] = useState(0);
  const [tripConflict, setTripConflict] = useState(false);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);
  const tripActionPending = useRef(false);
  const checkinPending = useRef(false);

  const staffId = profile?.id;
  const assignedBusId = profile?.assignedBusId;
  const assignmentKey = JSON.stringify([staffId, assignedBusId]);
  const isLoading = loadedAssignment !== assignmentKey;
  const activeTripId = activeTrip?.id;
  const currentBusId = bus?.id;
  const speedKmh = activeTripId && speedState?.tripId === activeTripId ? speedState.speedKmh : null;
  const isDriver = role === 'driver';
  const isAttendant = role === 'attendant';
  const assignedBus = useMemo(() => bus, [bus]);
  const isTripActive = activeTrip?.status === 'in_progress';
  const rosterReady = !!currentBusId && rosterReadyBusId === currentBusId;
  const tripsReady = !!currentBusId && tripsReadyBusId === currentBusId;
  const checkinsReady = !!activeTripId && checkinState?.tripId === activeTripId;
  const displayedError = [errorMessage, tripConflict ? MULTIPLE_ACTIVE_SCHOOL_TRIPS : null].filter(Boolean).join(' ');
  const latestStatusByStudent = useMemo(() => {
    const checkins = checkinState && activeTripId === checkinState.tripId ? checkinState.items : [];
    return latestSchoolCheckins(checkins);
  }, [activeTripId, checkinState]);

  useEffect(() => {
    let alive = true;
    const resolveBus = async () => {
      if (staffId) {
        if (assignedBusId) {
          const assigned = await getBus(assignedBusId);
          if (assigned) return assigned;
        }
        const buses = await listBusesForSchoolStaff(staffId);
        return buses[0] ?? null;
      }
      return null;
    };

    let stopRoster: (() => void) | undefined;
    let stopTrips: (() => void) | undefined;
    withTimeout(resolveBus(), 'Loading the school bus timed out. Check your connection and retry.', 10_000).then((nextBus) => {
      if (!alive) return;
      setErrorMessage(null);
      setTripConflict(false);
      setRosterReadyBusId(null);
      setTripsReadyBusId(null);
      setBus(nextBus);
      setRoster([]);
      setActiveTrip(null);
      setCheckinState(null);
      if (!nextBus) {
        setRoster([]);
        setActiveTrip(null);
        return;
      }
      stopRoster = subscribeWithTimeout<BusRosterStudent[]>((onValue, onError) => subscribeToBusRoster(nextBus.id, onValue, onError), (students) => {
        if (alive) {
          setRoster(students);
          setRosterReadyBusId(nextBus.id);
        }
      }, (error) => {
        if (alive) {
          setRoster([]);
          setRosterReadyBusId(null);
          setErrorMessage(`Could not load this bus roster: ${error.message}`);
        }
      }, 'Roster loading timed out. Check your connection and retry.', 15_000);
      stopTrips = subscribeWithTimeout<Trip[]>((onValue, onError) => subscribeToBusTrips(nextBus.id, onValue, onError), (trips) => {
        if (!alive) return;
        if (trips.length > 1) {
          setCheckinState(null);
          setActiveTrip(null);
          setTripsReadyBusId(null);
          setLocationStatus('Waiting for trip status before sharing GPS.');
          setTripConflict(true);
          return;
        }
        const current = trips[0] ?? null;
        setTripConflict(false);
        setCheckinState((previous) => previous?.tripId === current?.id ? previous : null);
        setActiveTrip(current);
        setTripsReadyBusId(nextBus.id);
      }, (error) => {
        if (alive) {
          setTripsReadyBusId(null);
          setActiveTrip(null);
          setCheckinState(null);
          setTripConflict(false);
          setLocationStatus('Waiting for trip status before sharing GPS.');
          setErrorMessage(`Could not load school trips: ${error.message}`);
        }
      }, 'Trip status loading timed out. Check your connection and retry.', 15_000);
    }).catch((error: unknown) => {
      if (alive) {
        stopRoster?.();
        stopTrips?.();
        setBus(null);
        setRoster([]);
        setActiveTrip(null);
        setErrorMessage(error instanceof Error ? error.message : 'Could not load the assigned bus.');
      }
    }).finally(() => { if (alive) setLoadedAssignment(assignmentKey); });

    return () => {
      alive = false;
      stopRoster?.();
      stopTrips?.();
    };
  }, [assignedBusId, assignmentKey, staffId, retryCount]);

  useEffect(() => {
    const tripId = activeTrip?.id;
    if (isLoading || !tripsReady || !tripId) return;
    let active = true;
    const unsubscribe = subscribeWithTimeout<Checkin[]>((onValue, onError) => subscribeToTripCheckins(tripId, onValue, onError), (items) => {
      if (active) setCheckinState({ tripId, items });
    }, (error) => {
      if (active) {
        setCheckinState(null);
        setErrorMessage(`Could not load trip check-ins: ${error.message}`);
      }
    }, 'Check-in loading timed out. Check your connection and retry.', 15_000);
    return () => { active = false; unsubscribe(); };
  }, [activeTrip?.id, isLoading, tripsReady, retryCount]);

  useEffect(() => {
    if (isLoading || !tripsReady || !isDriver || !activeTripId || !currentBusId || !staffId) return;
    let cancelled = false;
    let publishSequence = 0;
    let subscription: Location.LocationSubscription | null = null;
    let freshnessTimer: ReturnType<typeof setTimeout> | undefined;
    let publishTimer: ReturnType<typeof setTimeout> | undefined;
    let publishFailed = false;
    let watchAbandoned = false;
    let watchReady = false;
    let latestPublishedAt: number | null = null;
    let latestFixAt: number | null = null;
    const armPublishTimer = () => {
      clearTimeout(publishTimer);
      publishTimer = setTimeout(() => {
        publishTimer = undefined;
        if (cancelled) return;
        publishFailed = true;
        setLocationStatus('GPS updates are not being confirmed. Check your connection or retry GPS.');
        setGpsNeedsRetry(true);
      }, GPS_PUBLISH_TIMEOUT_MS);
    };
    const markStale = () => {
      publishSequence++;
      latestPublishedAt = null;
      latestFixAt = null;
      clearTimeout(freshnessTimer);
      clearTimeout(publishTimer);
      publishTimer = undefined;
      publishFailed = false;
      setLocation(null);
      setSpeedState(null);
      setLocationStatus('GPS location is stale. Check location services or retry GPS.');
      setGpsNeedsRetry(true);
    };

    const startGpsWatch = async () => {
      try {
        const permission = await withTimeout(
          Location.requestForegroundPermissionsAsync(),
          'GPS permission request timed out.',
          GPS_REQUEST_TIMEOUT_MS
        );
        if (cancelled) return;
        if (!permission.granted) {
          setLocationStatus('Location permission is required to broadcast the bus GPS.');
          setGpsNeedsRetry(true);
          return;
        }
        const position = await withTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
          'Getting the GPS location timed out.',
          GPS_REQUEST_TIMEOUT_MS
        );
        if (cancelled) return;
        const publish = (position: Location.LocationObject) => {
          if (cancelled) return;
          const { coords, timestamp } = position;
          if (isUsablePosition(position) && latestFixAt !== null && timestamp < latestFixAt &&
              isFreshLocationTimestamp(latestFixAt, Date.now(), MAX_LOCATION_AGE_MS)) {
            return;
          }
          const currentSequence = ++publishSequence;
          clearTimeout(freshnessTimer);
          latestPublishedAt = null;
          if (!isUsablePosition(position)) {
            latestFixAt = null;
            clearTimeout(publishTimer);
            publishTimer = undefined;
            publishFailed = false;
            setLocation(null);
            setSpeedState(null);
            setLocationStatus('GPS location is stale or invalid. Check location services or retry GPS.');
            setGpsNeedsRetry(true);
            return;
          }
          latestFixAt = timestamp;
          const next = { latitude: coords.latitude, longitude: coords.longitude };
          const nextSpeedKmh = coords.speed != null && Number.isFinite(coords.speed) &&
            coords.speed >= 0 && coords.speed * 3.6 <= 300
            ? coords.speed * 3.6
            : null;
          setLocation({ tripId: activeTripId, coords: next, timestamp });
          if (activeTripId) {
            setSpeedState(nextSpeedKmh == null ? null : { tripId: activeTripId, speedKmh: nextSpeedKmh });
          }
          if (!publishFailed) setLocationStatus('Sending bus GPS...');
          if (!publishTimer && !publishFailed) armPublishTimer();
          freshnessTimer = setTimeout(() => {
            if (cancelled || currentSequence !== publishSequence) return;
            markStale();
          }, Math.max(0, MAX_LOCATION_AGE_MS - (Date.now() - timestamp) + 1));
          const updatedAt = timestamp;
          void Promise.all([
            updateLiveLocation(currentBusId, {
              ...next,
              ...(coords.heading == null || !Number.isFinite(coords.heading) ||
                coords.heading < 0 || coords.heading > 360 ? {} : { heading: coords.heading }),
              updatedAt,
            }),
            nextSpeedKmh == null
              ? clearLiveVehicleSpeed(currentBusId)
              : updateLiveVehicleSpeed(currentBusId, { speed: nextSpeedKmh, updatedAt }),
          ]).then(() => {
            if (cancelled) return;
            if (currentSequence === publishSequence) {
              clearTimeout(publishTimer);
              publishTimer = undefined;
              publishFailed = false;
              if (!isFreshLocationTimestamp(updatedAt, Date.now(), MAX_LOCATION_AGE_MS)) {
                markStale();
                return;
              }
              latestPublishedAt = updatedAt;
              if (watchReady) {
                setLocationStatus(`GPS active · ${new Date(updatedAt).toLocaleTimeString()}`);
                setGpsNeedsRetry(false);
              } else {
                setLocationStatus('Starting GPS monitoring...');
              }
            } else if (!publishFailed && publishTimer &&
                isFreshLocationTimestamp(updatedAt, Date.now(), MAX_LOCATION_AGE_MS)) {
              armPublishTimer();
            }
          }, (error) => {
            console.error('Could not publish live school bus GPS:', error);
            if (!cancelled && currentSequence === publishSequence) {
              clearTimeout(publishTimer);
              publishTimer = undefined;
              publishFailed = true;
              setLocationStatus('GPS is on, but the bus location or speed could not be sent. Check your connection.');
              setGpsNeedsRetry(true);
            }
          });
        };
        publish(position);
        const watch = Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 5000, distanceInterval: 8 },
          (nextPosition) => { if (!watchAbandoned) publish(nextPosition); }
        ).then((nextSubscription) => {
          if (cancelled || watchAbandoned) {
            nextSubscription.remove();
            return null;
          }
          return nextSubscription;
        });
        subscription = await withTimeout(watch, 'Starting GPS monitoring timed out.', GPS_REQUEST_TIMEOUT_MS);
        if (cancelled) subscription?.remove();
        else if (subscription) {
          watchReady = true;
          locationSubscription.current = subscription;
          if (latestPublishedAt !== null) {
            if (isFreshLocationTimestamp(latestPublishedAt, Date.now(), MAX_LOCATION_AGE_MS)) {
              setLocationStatus(`GPS active · ${new Date(latestPublishedAt).toLocaleTimeString()}`);
              setGpsNeedsRetry(false);
            } else {
              markStale();
            }
          }
        }
      } catch (error) {
        if (cancelled) return;
        watchAbandoned = true;
        publishSequence++;
        clearTimeout(freshnessTimer);
        clearTimeout(publishTimer);
        setLocation(null);
        setSpeedState(null);
        console.error('School bus GPS watch failed:', error);
        setLocationStatus(error instanceof Error && error.message.endsWith('timed out.')
          ? `${error.message} Check location services or retry GPS.`
          : 'Could not start GPS. Check that location services are enabled.');
        setGpsNeedsRetry(true);
      }
    };
    void startGpsWatch();
    return () => {
      cancelled = true;
      clearTimeout(freshnessTimer);
      clearTimeout(publishTimer);
      subscription?.remove();
      if (locationSubscription.current === subscription) locationSubscription.current = null;
    };
  }, [isLoading, tripsReady, isDriver, activeTripId, currentBusId, staffId, gpsRetryCount]);

  useEffect(() => {
    if (!isLoading && tripsReady && !isTripActive) {
      if (isDriver && currentBusId) {
        void Promise.all([
          clearLiveVehicleSpeed(currentBusId),
          clearEmbeddedLiveVehicleSpeed(currentBusId),
        ]).catch((error) =>
          console.warn('Could not clear stale school bus speed:', error)
        );
      }
    }
  }, [isLoading, isTripActive, isDriver, currentBusId, tripsReady]);

  const handleTripToggle = async () => {
    if (tripActionPending.current) return;
    if (!tripsReady) {
      Alert.alert('Trip status unavailable', 'Wait for trip status or retry loading before starting or ending a trip.');
      return;
    }
    if (!staffId || !assignedBus) {
      Alert.alert('No bus assigned', 'Ask an administrator to assign you to a school bus.');
      return;
    }
    if (!isTripActive && !assignedBus.routeId) {
      Alert.alert('Route not assigned', 'Ask an administrator to assign a route to this bus before starting a trip.');
      return;
    }
    tripActionPending.current = true;
    setIsSavingTrip(true);
    try {
      if (isTripActive && activeTrip) {
        await finishSchoolTrip(activeTrip.id);
        locationSubscription.current?.remove();
        locationSubscription.current = null;
      } else {
        const permission = await withTimeout(
          Location.requestForegroundPermissionsAsync(),
          'GPS permission request timed out. Please try again.',
          GPS_REQUEST_TIMEOUT_MS
        );
        if (!permission.granted) {
          Alert.alert('Location permission needed', 'Allow location access before starting a school bus trip.');
          return;
        }
        const position = await withTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
          'Getting the GPS location timed out. Please try again.',
          GPS_REQUEST_TIMEOUT_MS
        );
        if (!isUsablePosition(position)) {
          throw new Error('GPS location is stale or invalid. Check location services and try again.');
        }
        await startSchoolTrip(assignedBus.id);
      }
      Haptics.selectionAsync().catch(() => undefined);
    } catch (error) {
      console.error('Could not update school trip:', error);
      Alert.alert(isTripActive ? 'Could not end trip' : 'Could not start trip', error instanceof Error ? error.message : 'Please check your connection and try again.');
    } finally {
      tripActionPending.current = false;
      setIsSavingTrip(false);
    }
  };

  const handleCheckin = async (student: BusRosterStudent, type: CheckinType) => {
    if (checkinPending.current) return;
    if (!staffId || !assignedBus || !activeTrip || !rosterReady || !tripsReady || !checkinsReady) {
      Alert.alert('Check-ins unavailable', 'Wait for the active trip and attendance data, or retry loading.');
      return;
    }
    checkinPending.current = true;
    try {
      setIsSavingCheckin(true);
      const checkinLocation = getCheckinLocation(location, activeTrip.id);
      await recordSchoolCheckin(activeTrip.id, assignedBus.id, student, type, staffId, checkinLocation, note);
      setNote('');
      Haptics.selectionAsync().catch(() => undefined);
    } catch (error) {
      console.error('Could not record student check-in:', error);
      Alert.alert('Check-in was not saved', error instanceof Error ? error.message : 'Check your connection and try again.');
    } finally {
      checkinPending.current = false;
      setIsSavingCheckin(false);
    }
  };

  if (status === 'loading' || isLoading) {
    return <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: theme.background }]}><ActivityIndicator style={{ marginTop: 40 }} color={theme.tint} /></SafeAreaView>;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.select({ ios: 'padding', android: undefined })}>
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <SettingsButton style={styles.toolbar} />
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.heading, { color: theme.text }]}>{isAttendant ? 'Attendant Check-ins' : 'Driver Tools'}</Text>
            {!assignedBus ? (
              <Text style={[styles.description, { color: theme.icon }]}>{errorMessage ? 'School bus assignment unavailable.' : 'No school bus is assigned to your profile yet. Ask an administrator to add you to a bus.'}</Text>
            ) : <>
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Assigned Bus</Text>
                <Text style={[styles.sectionValue, { color: theme.text }]}>{assignedBus.nickname || `Bus ${assignedBus.id.slice(0, 6)}`}</Text>
                <Text style={[styles.sectionHint, { color: theme.icon }]}>{assignedBus.plateNumber || 'No plate number'} · {assignedBus.routeId ? `Route ${assignedBus.routeId}` : 'No route assigned'}</Text>
              </View>

              {isDriver ? <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>School trip GPS</Text>
                <Text style={[styles.sectionHint, { color: theme.icon }]}>{!tripsReady ? 'Trip status unavailable or loading; GPS sharing is paused.' : isTripActive ? locationStatus : 'Start the trip to share continuous GPS with parents and the school.'}</Text>
                {tripsReady && isTripActive && gpsNeedsRetry ? <Button title="Retry GPS" onPress={() => {
                  setGpsNeedsRetry(false);
                  setLocationStatus('Restarting bus GPS...');
                  setGpsRetryCount((count) => count + 1);
                }} color={theme.tint} /> : null}
                {isTripActive && speedKmh != null ? (
                  <View style={[styles.speedBadge, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
                    <Text style={[styles.speedLabel, { color: theme.icon }]}>Current GPS speed</Text>
                    <Text style={[styles.speedValue, { color: theme.text }]}>{formatSpeed(speedKmh, unit)}</Text>
                  </View>
                ) : null}
                <Button title={isSavingTrip ? 'Saving trip...' : isTripActive ? 'End Trip' : 'Start Trip'} onPress={handleTripToggle} disabled={!tripsReady || isSavingTrip} color={theme.tint} />
              </View> : null}

              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Student roster</Text>
                <Text style={[styles.sectionHint, { color: theme.icon }]}>
                  {!tripsReady ? 'Trip status unavailable or loading.' : activeTrip ? `Active trip · ${activeTrip.shift ?? ''} ${activeTrip.date ?? ''}` : isDriver ? 'Start a trip before marking students.' : 'Waiting for the driver to start the bus trip.'}
                </Text>
                {!rosterReady ? <Text style={[styles.sectionHint, { color: theme.icon }]}>Student roster is unavailable or still loading.</Text> :
                  roster.length === 0 ? <Text style={[styles.sectionHint, { color: theme.icon }]}>No students are assigned to this bus. Assign each student a defaultBusId under their parent account.</Text> : null}
                {roster.map((student) => {
                  const lastCheckin = latestStatusByStudent.get(schoolStudentKey(student.parentId, student.id));
                  const statusLabel = !tripsReady || (activeTrip && !checkinsReady) ? 'Check-ins unavailable or loading' :
                    !lastCheckin ? 'Expected' : lastCheckin.type === 'boarded' ? 'On bus' : 'Dropped off';
                  return <View key={`${student.parentId}/${student.id}`} style={[styles.studentRow, { borderBottomColor: theme.border }]}>
                    <View style={styles.studentDetails}>
                      <Text style={[styles.studentName, { color: theme.text }]}>{student.displayName}</Text>
                      <Text style={[styles.sectionHint, { color: theme.icon }]}>{statusLabel}</Text>
                    </View>
                    <View style={styles.checkinActions}>
                      <Button title="On" onPress={() => handleCheckin(student, 'boarded')} disabled={!activeTrip || !rosterReady || !tripsReady || !checkinsReady || isSavingCheckin} color="#16a34a" />
                      <Button title="Off" onPress={() => handleCheckin(student, 'dropped')} disabled={!activeTrip || !rosterReady || !tripsReady || !checkinsReady || isSavingCheckin} color="#d97706" />
                    </View>
                  </View>;
                })}
                <TextInput value={note} onChangeText={setNote} placeholder="Optional note for the next check-in" placeholderTextColor={theme.icon} style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]} maxLength={500} />
              </View>
            </>}
            {displayedError ? <>
              <Text accessibilityRole="alert" style={styles.error}>{displayedError}</Text>
              <Button title="Retry school data" onPress={() => {
                setErrorMessage(null);
                setTripConflict(false);
                setLoadedAssignment(null);
                setCheckinState(null);
                setRosterReadyBusId(null);
                setTripsReadyBusId(null);
                setLocationStatus('Waiting for trip status before sharing GPS.');
                setRetryCount((count) => count + 1);
              }} color={theme.tint} />
            </> : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { width: '100%', alignSelf: 'center', maxWidth: 1000, flexGrow: 1, paddingHorizontal: Layout.pageGutter, paddingTop: 20, paddingBottom: 36 },
  toolbar: { position: 'relative', top: 0, right: 0, alignSelf: 'flex-end', marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 18, padding: 20, gap: 22 },
  heading: { fontSize: 24, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 21 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  sectionValue: { fontSize: 16, fontWeight: '600' },
  sectionHint: { fontSize: 13, lineHeight: 19 },
  speedBadge: { alignSelf: 'flex-start', minWidth: 150, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 10, gap: 2 },
  speedLabel: { fontSize: 12 },
  speedValue: { fontSize: 19, fontWeight: '700' },
  studentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 10 },
  studentDetails: { flex: 1, gap: 2 },
  studentName: { fontSize: 14, fontWeight: '600' },
  checkinActions: { flexDirection: 'row', gap: 4 },
  input: { borderWidth: 1, borderRadius: 10, padding: 11, fontSize: 14 },
  error: { color: '#dc2626', fontSize: 13 },
});
