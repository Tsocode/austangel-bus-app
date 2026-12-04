import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@react-navigation/native';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LocationAutocomplete, PlaceResult } from '@/components/LocationAutocomplete';
import { deleteSavedPickupLocation, getSavedPickupLocation, savePickupLocation } from '@/services/firestore/savedPickup';
import { useAuthContext } from '@/providers/AuthProvider';

let FreeMap: any = null;
if (Platform.OS !== 'web') {
  try {
    FreeMap = require('@/components/maps/FreeMap').default;
  } catch (error) {
    console.warn('Saved pickup map could not be loaded:', error);
  }
}

const formatAddress = (result: Location.LocationGeocodedAddress | undefined) =>
  result ? [result.name, result.street, result.city, result.region, result.country].filter(Boolean).join(', ') : '';

export default function PickupLocationScreen() {
  const router = useRouter();
  const theme = useTheme();
  const primaryColor = typeof theme.colors.primary === 'string' ? theme.colors.primary : '#0a7ea4';
  const { profile } = useAuthContext();
  const [pickupQuery, setPickupQuery] = useState('');
  const [pickup, setPickup] = useState<PlaceResult | null>(null);
  const [mapCenter, setMapCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!profile?.id) {
        setLoading(false);
        return;
      }
      try {
        const saved = await getSavedPickupLocation(profile.id);
        if (!active || !saved) return;
        const place: PlaceResult = {
          latitude: saved.latitude,
          longitude: saved.longitude,
          address: saved.address,
          title: 'Saved pickup',
        };
        setPickup(place);
        setPickupQuery(place.address);
        setMapCenter(place);
      } catch (error) {
        console.warn('Could not load saved pickup:', error);
        if (active) Alert.alert('Could not load pickup point', 'Check your connection and try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [profile?.id]);

  const selectPickup = (place: PlaceResult) => {
    setPickup(place);
    setPickupQuery(place.address);
    setMapCenter({ latitude: place.latitude, longitude: place.longitude });
  };

  const handleMapTap = async (coordinate: { latitude: number; longitude: number }) => {
    setMapCenter(coordinate);
    let address = '';
    try {
      address = formatAddress((await Location.reverseGeocodeAsync(coordinate))[0]);
    } catch (error) {
      console.warn('Could not resolve saved pickup address:', error);
    }
    const label = address || `Pinned pickup (${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)})`;
    setPickup({ ...coordinate, address: label, title: 'Saved pickup' });
    setPickupQuery(label);
  };

  const handleUseCurrentLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Location permission needed', 'Allow location access to set your pickup here, or search for a place.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await handleMapTap({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    } catch (error) {
      Alert.alert('Location unavailable', error instanceof Error ? error.message : 'Search for a place or try again.');
    }
  };

  const handleSave = async () => {
    if (!profile?.id || !pickup) return;
    setSaving(true);
    try {
      await savePickupLocation(profile.id, {
        latitude: pickup.latitude,
        longitude: pickup.longitude,
        address: pickup.address,
      });
      Alert.alert('Pickup point saved', 'It will be prefilled the next time you book a ride.');
      router.back();
    } catch (error) {
      Alert.alert('Could not save pickup point', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!profile?.id || !pickup) return;
    try {
      await deleteSavedPickupLocation(profile.id);
      setPickup(null);
      setPickupQuery('');
      setMapCenter(null);
      Alert.alert('Pickup point removed', 'Your saved pickup point has been deleted.');
    } catch (error) {
      Alert.alert('Could not remove pickup point', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={24} color={primaryColor} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.colors.text }]}>My pickup point</Text>
            <Text style={[styles.subtitle, { color: theme.colors.text }]}>Save a place you use often. You can change it anytime.</Text>
          </View>
        </View>

        <LocationAutocomplete
          label="Search for a place"
          placeholder="Search an address or landmark"
          value={pickupQuery}
          onChangeText={(value) => { setPickupQuery(value); setPickup(null); }}
          onSelect={selectPickup}
        />

        <TouchableOpacity style={[styles.currentButton, { borderColor: primaryColor }]} onPress={() => void handleUseCurrentLocation()}>
          <MaterialIcons name="my-location" size={18} color={primaryColor} />
          <Text style={[styles.currentButtonText, { color: primaryColor }]}>Use my current location</Text>
        </TouchableOpacity>

        {mapCenter && FreeMap ? (
          <View style={styles.mapFrame}>
            <FreeMap
              key={`${mapCenter.latitude.toFixed(5)}-${mapCenter.longitude.toFixed(5)}`}
              style={styles.map}
              center={mapCenter}
              zoomDelta={0.012}
              points={pickup ? [{ id: 'saved-pickup', coordinate: pickup, title: 'Pickup point', color: '#16a34a' }] : []}
              onPress={(coordinate: { latitude: number; longitude: number }) => void handleMapTap(coordinate)}
            />
            {Platform.OS === 'web' ? <Text style={[styles.mapHint, { color: theme.colors.text }]}>Search for an address on web. Tap-to-pin is available in the mobile app.</Text> : null}
          </View>
        ) : (
          <View style={[styles.mapPlaceholder, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <MaterialIcons name="location-pin" size={30} color={primaryColor} />
            <Text style={[styles.mapHint, { color: theme.colors.text }]}>Search for a place or use your current location to set a pickup pin.</Text>
          </View>
        )}

        {pickup ? <Text style={[styles.selectedAddress, { color: theme.colors.text }]}>{pickup.address}</Text> : null}

        <TouchableOpacity
          style={[styles.saveButton, { backgroundColor: theme.colors.primary, opacity: !pickup || loading || saving ? 0.6 : 1 }]}
          onPress={() => void handleSave()}
          disabled={!pickup || loading || saving}>
          {loading || saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save my pickup point</Text>}
        </TouchableOpacity>

        {pickup ? <TouchableOpacity style={styles.deleteButton} onPress={() => void handleDelete()}>
          <Text style={[styles.deleteButtonText, { color: '#b91c1c' }]}>Remove saved pickup</Text>
        </TouchableOpacity> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 20, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 6 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20, marginTop: 4, opacity: 0.8 },
  currentButton: { alignSelf: 'flex-start', minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  currentButtonText: { fontSize: 14, fontWeight: '700' },
  mapFrame: { height: 350, borderRadius: 16, overflow: 'hidden' },
  map: { flex: 1 },
  mapPlaceholder: { minHeight: 220, borderWidth: 1, borderRadius: 16, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  mapHint: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  selectedAddress: { fontSize: 14, lineHeight: 20 },
  saveButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  saveButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  deleteButton: { alignSelf: 'center', padding: 10 },
  deleteButtonText: { fontSize: 14, fontWeight: '600' },
});
