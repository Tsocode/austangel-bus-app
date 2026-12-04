import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GOOGLE_MAPS_LEGACY_API_KEY, GOOGLE_PLACES_API_KEY, MAPBOX_TOKEN, USE_GOOGLE_MAPS } from '@/constants/mapProvider';
import { searchOpenMapPlaces } from '@/services/maps/openMapGeocoding';

export type PlaceResult = { latitude: number; longitude: number; address: string; title: string; placeId?: string };

/** Debounced Google Places or free OpenStreetMap-based location search. */
export function LocationAutocomplete({
  label, labelColor, placeholder, value, onChangeText, onSelect, resultsLayout = 'overlay', maxResults = 6,
}: {
  label?: string; labelColor?: string; placeholder: string; value: string; onChangeText: (value: string) => void;
  onSelect: (place: PlaceResult) => void;
  resultsLayout?: 'overlay' | 'inline'; maxResults?: number;
}) {
  const [searchResults, setSearchResults] = useState<{ query: string; items: PlaceResult[] }>({ query: '', items: [] });
  const [loadingQuery, setLoadingQuery] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const requestId = useRef(0);
  const selectionRequestId = useRef(0);
  const selectedValue = useRef('');
  const newSessionToken = () => `austangel-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const sessionToken = useRef('');
  const currentQuery = value.trim();
  const results = searchResults.query === currentQuery ? searchResults.items : [];
  const loading = loadingQuery === currentQuery || resolving;

  useEffect(() => {
    const query = value.trim();
    const id = ++requestId.current;
    if (query === selectedValue.current || query.length < 3) {
      if (query.length < 3) sessionToken.current = newSessionToken();
      return () => { requestId.current += 1; selectionRequestId.current += 1; };
    }
    const timer = setTimeout(async () => {
      if (requestId.current !== id) return;
      setLoadingQuery(query);
      try {
        const googleKey = GOOGLE_PLACES_API_KEY || GOOGLE_MAPS_LEGACY_API_KEY;
        const mapboxToken = MAPBOX_TOKEN;
        let places: PlaceResult[] = [];
        if (googleKey) {
          if (!sessionToken.current) sessionToken.current = newSessionToken();
          const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': googleKey,
              'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text',
            },
            body: JSON.stringify({ input: query, sessionToken: sessionToken.current }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error?.message ?? `Google Places rejected the request (${response.status})`);
          places = (data.suggestions ?? []).slice(0, 6).flatMap((item: any) => {
            const prediction = item.placePrediction;
            if (!prediction?.placeId) return [];
            return [{
              title: prediction.structuredFormat?.mainText?.text ?? prediction.text?.text ?? '',
              address: prediction.text?.text ?? '', latitude: Number.NaN, longitude: Number.NaN,
              placeId: prediction.placeId,
            }];
          });
        } else if (mapboxToken) {
          const response = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(query)}&limit=6&access_token=${encodeURIComponent(mapboxToken)}`);
          if (!response.ok) throw new Error(`Mapbox search failed (${response.status})`);
          const data = await response.json();
          places = (data.features ?? []).map((item: any) => ({
            title: item.properties?.name ?? item.properties?.full_address,
            address: item.properties?.full_address ?? item.properties?.name,
            longitude: item.geometry.coordinates[0], latitude: item.geometry.coordinates[1],
          }));
        } else {
          places = await searchOpenMapPlaces(query);
        }
        places = places.filter((place) => place.placeId || (Number.isFinite(place.latitude) && Number.isFinite(place.longitude) && (place.latitude !== 0 || place.longitude !== 0)));
        if (!places.length && (googleKey || mapboxToken)) places = await searchOpenMapPlaces(query);
        if (requestId.current === id) setSearchResults({ query, items: places });
      } catch (error) {
        console.warn('Location autocomplete failed', error);
        try {
          const fallback = await searchOpenMapPlaces(query);
          if (requestId.current === id) setSearchResults({ query, items: fallback });
        } catch (fallbackError) {
          console.warn('Open map location fallback failed', fallbackError);
          if (requestId.current === id) {
            setSearchResults({ query, items: [] });
            setSelectionError('Location search is unavailable. Check your connection and try again.');
          }
        }
      } finally { if (requestId.current === id) setLoadingQuery(null); }
    }, USE_GOOGLE_MAPS ? 300 : 700);
    return () => {
      clearTimeout(timer);
      requestId.current += 1;
      selectionRequestId.current += 1;
    };
  }, [value]);

  const updateQuery = (text: string) => {
    requestId.current += 1;
    selectionRequestId.current += 1;
    setLoadingQuery(null);
    setResolving(false);
    setSearchResults({ query: '', items: [] });
    setSelectionError(null);
    onChangeText(text);
  };

  return <View style={[styles.wrap, resultsLayout === 'overlay' && results.length > 0 && styles.activeWrap]}>
    {label ? <Text style={[styles.label, labelColor ? { color: labelColor } : null]}>{label}</Text> : null}
    <View style={styles.inputRow}>
      <MaterialIcons name="search" size={20} color="#475569" />
      <TextInput value={value} onChangeText={updateQuery} placeholder={placeholder}
        placeholderTextColor="#64748b" style={styles.input} autoCorrect={false} />
      {loading ? <ActivityIndicator size="small" /> : value ? <Pressable accessibilityLabel="Clear search" onPress={() => updateQuery('')} style={styles.clear}><Text style={styles.clearText}>×</Text></Pressable> : null}
    </View>
    {results.length > 0 ? <View style={[styles.dropdown, resultsLayout === 'inline' && styles.inlineDropdown]}>{results.slice(0, maxResults).map((place, index) => <Pressable
      key={`${place.placeId ?? `${place.latitude}-${place.longitude}`}-${index}`} style={styles.result} onPress={async () => {
        setSelectionError(null);
        const selectionId = ++selectionRequestId.current;
        requestId.current += 1;
        setLoadingQuery(null);
        let resolvedPlace = place;
        const placesKey = GOOGLE_PLACES_API_KEY || GOOGLE_MAPS_LEGACY_API_KEY;
        if (place.placeId && placesKey) {
          setResolving(true);
          try {
            const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(place.placeId)}?sessionToken=${encodeURIComponent(sessionToken.current)}`, {
              headers: { 'X-Goog-Api-Key': placesKey, 'X-Goog-FieldMask': 'location,formattedAddress' },
            });
            const details = await response.json();
            if (!response.ok || !details.location) throw new Error(details.error?.message ?? 'Google Place Details returned no coordinates.');
            resolvedPlace = { ...place, latitude: details.location.latitude, longitude: details.location.longitude, address: details.formattedAddress ?? place.address };
          } catch (error) {
            if (selectionRequestId.current !== selectionId) return;
            console.warn('Google Place Details failed; resolving with OpenStreetMap.', error);
            try {
              const fallback = await searchOpenMapPlaces(place.address || place.title, 1);
              if (fallback[0]) resolvedPlace = fallback[0];
            } catch (fallbackError) {
              console.warn('Could not resolve selected place coordinates.', fallbackError);
            }
          } finally {
            if (selectionRequestId.current === selectionId) {
              setResolving(false);
              sessionToken.current = newSessionToken();
            }
          }
        }
        if (selectionRequestId.current !== selectionId) return;
        if (!Number.isFinite(resolvedPlace.latitude) || !Number.isFinite(resolvedPlace.longitude) ||
            Math.abs(resolvedPlace.latitude) > 90 || Math.abs(resolvedPlace.longitude) > 180) {
          setSelectionError('Could not find coordinates for this place. Please try another result.');
          return;
        }
        selectedValue.current = resolvedPlace.address; onChangeText(resolvedPlace.address); setSearchResults({ query: '', items: [] }); onSelect(resolvedPlace);
      }}>
      <Text numberOfLines={1} style={styles.title}>{place.title}</Text>
      <Text numberOfLines={1} style={styles.address}>{place.address}</Text>
    </Pressable>)}</View> : null}
    {selectionError ? <Text accessibilityRole="alert" style={styles.error}>{selectionError}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { zIndex: 1 }, activeWrap: { zIndex: 100, elevation: 20 }, label: { fontSize: 16, fontWeight: '700', color: '#1f2937', marginBottom: 8 },
  inputRow: { minHeight: 50, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, backgroundColor: '#fff' },
  input: { flex: 1, minHeight: 48, fontSize: 16, color: '#0f172a' }, clear: { width: 34, height: 40, justifyContent: 'center', alignItems: 'center' }, clearText: { fontSize: 26, color: '#334155' },
  dropdown: { position: 'absolute', top: 56, left: 0, right: 0, zIndex: 50, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#cbd5e1', elevation: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8 },
  inlineDropdown: { position: 'relative', top: 0, left: 0, right: 0, marginTop: 6, zIndex: 1 },
  result: { minHeight: 58, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#cbd5e1' }, title: { fontSize: 15, fontWeight: '600', color: '#0f172a' }, address: { fontSize: 13, color: '#475569', marginTop: 2 },
  error: { color: '#b91c1c', fontSize: 13, marginTop: 4 },
});
