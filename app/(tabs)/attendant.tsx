import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Button, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsButton } from '@/components/ui/SettingsButton';
import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useAuthContext } from '@/providers/AuthProvider';
import { Checkin, CheckinType } from '@/models/checkin';
import { Trip } from '@/models/trip';
import { latestSchoolCheckins, schoolStudentKey } from '@/utils/schoolCheckins';
import { getBus, listBusesForSchoolStaff } from '@/services/firestore/buses';
import {
  BusRosterStudent,
  recordSchoolCheckin,
  subscribeToBusRoster,
  subscribeToBusTrips,
  subscribeToTripCheckins,
} from '@/services/firestore/school';

export default function AttendantScreen() {
  const { profile, status } = useAuthContext();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const [bus, setBus] = useState<{ id: string; nickname?: string } | null>(null);
  const [roster, setRoster] = useState<BusRosterStudent[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [checkinState, setCheckinState] = useState<{ tripId: string; items: Checkin[] } | null>(null);
  const [filter, setFilter] = useState('');
  const [note, setNote] = useState('');
  const [loadedAssignment, setLoadedAssignment] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const assignmentKey = JSON.stringify([profile?.id, profile?.assignedBusId]);
  const isLoading = loadedAssignment !== assignmentKey;

  useEffect(() => {
    let alive = true;
    let stopRoster: (() => void) | undefined;
    let stopTrips: (() => void) | undefined;
    const loadAssignedBus = async () => {
      if (profile?.assignedBusId) return getBus(profile.assignedBusId);
      if (profile?.id) return (await listBusesForSchoolStaff(profile.id))[0] ?? null;
      return null;
    };
    loadAssignedBus().then((assignedBus) => {
      if (!alive) return;
      setErrorMessage(null);
      if (!assignedBus) {
        setBus(null);
        setRoster([]);
        setActiveTrip(null);
        return;
      }
      setBus(assignedBus);
      setRoster([]);
      setActiveTrip(null);
      stopRoster = subscribeToBusRoster(assignedBus.id, (students) => {
        if (alive) setRoster(students);
      }, (error) => { if (alive) setErrorMessage(error.message); });
      stopTrips = subscribeToBusTrips(assignedBus.id, (trips) => {
        if (!alive) return;
        const current = trips.sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0] ?? null;
        setActiveTrip(current);
      }, (error) => { if (alive) setErrorMessage(error.message); });
    }).catch((error: unknown) => {
      if (alive) {
        setBus(null);
        setRoster([]);
        setActiveTrip(null);
        setErrorMessage(error instanceof Error ? error.message : 'Could not load your assigned bus.');
      }
    }).finally(() => { if (alive) setLoadedAssignment(assignmentKey); });
    return () => {
      alive = false;
      stopRoster?.();
      stopTrips?.();
    };
  }, [assignmentKey, profile?.id, profile?.assignedBusId]);

  useEffect(() => {
    const tripId = activeTrip?.id;
    if (!tripId) return;
    let active = true;
    const unsubscribe = subscribeToTripCheckins(tripId, (items) => {
      if (active) setCheckinState({ tripId, items });
    }, (error) => { if (active) setErrorMessage(error.message); });
    return () => { active = false; unsubscribe(); };
  }, [activeTrip?.id]);

  const latestStatus = useMemo(() => {
    const checkins = checkinState && activeTrip?.id === checkinState.tripId ? checkinState.items : [];
    return latestSchoolCheckins(checkins);
  }, [activeTrip?.id, checkinState]);

  const filteredRoster = useMemo(() => {
    const search = filter.trim().toLocaleLowerCase();
    return search ? roster.filter((student) => student.displayName.toLocaleLowerCase().includes(search)) : roster;
  }, [filter, roster]);

  const saveCheckin = async (student: BusRosterStudent, type: CheckinType) => {
    if (!activeTrip || !bus || !profile?.id) {
      Alert.alert('Trip not active', 'Check-ins can be recorded after the driver starts this bus trip.');
      return;
    }
    try {
      setSavingStudentId(student.id);
      await recordSchoolCheckin(activeTrip.id, bus.id, student, type, profile.id, null, note);
      setNote('');
    } catch (error) {
      console.error('Attendant check-in failed:', error);
      Alert.alert('Check-in not saved', error instanceof Error ? error.message : 'Check your connection and try again.');
    } finally {
      setSavingStudentId(null);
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
          <Text style={[styles.heading, { color: theme.text }]}>Attendant Check-ins</Text>
          <Text style={[styles.subtitle, { color: theme.icon }]}>
            {bus ? `${bus.nickname || `Bus ${bus.id.slice(0, 6)}`} · ${activeTrip ? 'Trip active' : 'Waiting for driver'}` : 'An administrator must assign you to a school bus.'}
          </Text>
          {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}

          {bus ? <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Assigned student roster</Text>
            <TextInput
              placeholder="Search student"
              value={filter}
              onChangeText={setFilter}
              style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.text }]}
              placeholderTextColor={theme.icon}
            />
            <TextInput
              placeholder="Optional note for the next check-in"
              value={note}
              onChangeText={setNote}
              maxLength={500}
              style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.text }]}
              placeholderTextColor={theme.icon}
            />
            {roster.length === 0 ? <Text style={[styles.empty, { color: theme.icon }]}>No students are assigned to this bus. Their parent account needs to set the child&apos;s defaultBusId.</Text> : null}
            {filteredRoster.map((student) => {
              const checkin = latestStatus.get(schoolStudentKey(student.parentId, student.id));
              const statusLabel = !checkin ? 'Expected' : checkin.type === 'boarded' ? 'On bus' : 'Dropped off';
              return <View key={`${student.parentId}/${student.id}`} style={[styles.row, { borderBottomColor: theme.border }]}>
                <View style={styles.studentDetails}>
                  <Text style={[styles.studentName, { color: theme.text }]}>{student.displayName}</Text>
                  <Text style={[styles.studentStatus, { color: theme.icon }]}>{statusLabel}</Text>
                </View>
                <View style={styles.actions}>
                  <Button title={savingStudentId === student.id ? '…' : 'On'} onPress={() => saveCheckin(student, 'boarded')} disabled={!activeTrip || savingStudentId !== null} color="#16a34a" />
                  <Button title={savingStudentId === student.id ? '…' : 'Off'} onPress={() => saveCheckin(student, 'dropped')} disabled={!activeTrip || savingStudentId !== null} color="#d97706" />
                </View>
              </View>;
            })}
          </View> : null}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { width: '100%', alignSelf: 'center', maxWidth: 1000, flexGrow: 1, paddingHorizontal: Layout.pageGutter, paddingTop: 20, paddingBottom: 36, gap: 14 },
  toolbar: { position: 'relative', top: 0, right: 0, alignSelf: 'flex-end', marginBottom: -2 },
  heading: { fontSize: 23, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  section: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, padding: 11, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 9, gap: 10 },
  studentDetails: { flex: 1 },
  studentName: { fontSize: 14, fontWeight: '600' },
  studentStatus: { fontSize: 12, marginTop: 3 },
  actions: { flexDirection: 'row', gap: 5 },
  empty: { fontSize: 13, lineHeight: 19 },
  error: { color: '#dc2626', fontSize: 13 },
});
