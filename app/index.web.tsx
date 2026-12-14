import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Link, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const ink = '#102128';
const panel = '#172d35';
const line = '#29434b';
const muted = '#b7c8cc';
const aqua = '#5bd3c8';

export default function PublicHomePage() {
  const router = useRouter();
  const extra = Constants.expoConfig?.extra ?? {};
  const supportEmail = typeof extra.expoPublicSupportEmail === 'string' ? extra.expoPublicSupportEmail : '';
  const { width } = useWindowDimensions();
  const wide = width >= 820;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={[styles.page, { paddingHorizontal: wide ? 28 : 18 }]}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <MaterialIcons name="directions-bus" size={24} color={ink} />
            </View>
            <Text style={styles.brandName}>AUSTANGEL</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(auth)/select-service')}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <Text style={styles.headerButtonText}>Open the app</Text>
          </Pressable>
        </View>

        <View style={[styles.hero, !wide && styles.heroStack]}>
          <View style={styles.heroCopy}>
            <Text style={styles.kicker}>SCHOOL TRANSPORT · EVERYDAY TRAVEL</Text>
            <Text style={[styles.title, !wide && styles.titleNarrow]}>A clearer view of every journey.</Text>
            <Text style={styles.lead}>
              Austangel brings school transport coordination and travel tools together in one app, with trip details and authorized live location when a driver is on an active route.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/select-service')}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
              <Text style={styles.primaryButtonText}>Continue to Austangel</Text>
              <MaterialIcons name="arrow-forward" size={20} color={ink} />
            </Pressable>
            <Text style={styles.heroNote}>Location sharing requires permission and an active trip.</Text>
          </View>
          <View style={[styles.journeyCard, !wide && styles.journeyCardNarrow]}>
            <View style={styles.mapDecor}>
              <View style={styles.routeLine} />
              <View style={[styles.pin, styles.pinStart]}><MaterialIcons name="home" size={18} color={ink} /></View>
              <View style={[styles.pin, styles.pinEnd]}><MaterialIcons name="place" size={20} color={ink} /></View>
              <View style={styles.busBadge}><MaterialIcons name="directions-bus" size={34} color={ink} /></View>
            </View>
            <View style={styles.cardCaption}>
              <View>
                <Text style={styles.cardEyebrow}>AUSTANGEL</Text>
                <Text style={styles.cardTitle}>Journeys, at a glance</Text>
              </View>
              <MaterialIcons name="near-me" size={23} color={aqua} />
            </View>
            <Text style={styles.cardBody}>Trip coordination for families, school teams, and travel passengers.</Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.kicker}>WHAT YOU CAN DO</Text>
          <Text style={styles.sectionTitle}>One app for two kinds of journeys.</Text>
        </View>
        <View style={[styles.featureGrid, !wide && styles.featureGridNarrow]}>
          <View style={styles.feature}>
            <View style={styles.featureIcon}><MaterialIcons name="school" size={25} color={aqua} /></View>
            <Text style={styles.featureTitle}>School transport</Text>
            <Text style={styles.featureBody}>Authorized families and school staff can coordinate bus assignments, view trip information, and follow active bus locations.</Text>
          </View>
          <View style={styles.feature}>
            <View style={styles.featureIcon}><MaterialIcons name="route" size={25} color={aqua} /></View>
            <Text style={styles.featureTitle}>Travel services</Text>
            <Text style={styles.featureBody}>Travel tools support trip planning and trip monitoring. Online booking and payments are currently being prepared and are not available.</Text>
          </View>
          <View style={styles.feature}>
            <View style={styles.featureIcon}><MaterialIcons name="location-on" size={25} color={aqua} /></View>
            <Text style={styles.featureTitle}>Clear location sharing</Text>
            <Text style={styles.featureBody}>Driver location is shared for active trips with people authorized to view that journey. Location tracking is foreground-only.</Text>
          </View>
        </View>

        <View style={styles.notice}>
          <MaterialIcons name="info-outline" size={22} color={aqua} />
          <View style={styles.noticeCopy}>
            <Text style={styles.noticeTitle}>A note about availability</Text>
            <Text style={styles.noticeBody}>Some travel booking and payment features are not yet available. School transport access depends on an authorized account and the school’s setup.</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <Text style={styles.footerName}>Austangel</Text>
            <Text style={styles.footerText}>School transport and travel tools.</Text>
          </View>
          <View style={styles.footerLinks}>
            <Pressable accessibilityRole="link" onPress={() => router.push('/privacy')}>
              <Text style={styles.footerLink}>Privacy notice</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => router.push('/terms')}>
              <Text style={styles.footerLink}>Terms of service</Text>
            </Pressable>
            <Link href="/delete-account" style={styles.footerLink}>Account deletion</Link>
            {supportEmail ? (
              <Text style={styles.footerPending}>Support: {supportEmail} (confirm mailbox monitoring before launch)</Text>
            ) : (
              <Text style={styles.footerPending}>Support contact is not configured for this build.</Text>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: ink },
  page: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 28, paddingBottom: 44 },
  header: { minHeight: 86, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: line },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: aqua, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: '#f4f8f8', fontSize: 15, fontWeight: '900', letterSpacing: 2.2 },
  headerButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1, borderColor: line, justifyContent: 'center' },
  headerButtonText: { color: '#f4f8f8', fontSize: 15, fontWeight: '700' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 44, paddingTop: 76, paddingBottom: 82 },
  heroStack: { alignItems: 'stretch', gap: 30, paddingTop: 48, paddingBottom: 56 },
  heroCopy: { flex: 1.12, alignItems: 'flex-start' },
  kicker: { color: aqua, fontSize: 13, fontWeight: '800', letterSpacing: 1.7 },
  title: { maxWidth: 660, marginTop: 18, color: '#f4f8f8', fontSize: 56, lineHeight: 62, fontWeight: '800', letterSpacing: -1.8 },
  titleNarrow: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  lead: { maxWidth: 610, marginTop: 20, color: muted, fontSize: 19, lineHeight: 30 },
  primaryButton: { minHeight: 54, marginTop: 28, paddingHorizontal: 22, borderRadius: 14, backgroundColor: aqua, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  primaryButtonText: { color: ink, fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.82 },
  heroNote: { marginTop: 12, color: '#8fa6ab', fontSize: 13, lineHeight: 19 },
  journeyCard: { flex: 0.88, minHeight: 360, padding: 20, borderRadius: 26, borderWidth: 1, borderColor: line, backgroundColor: panel },
  journeyCardNarrow: { flex: undefined, minHeight: 340 },
  mapDecor: { flex: 1, minHeight: 245, overflow: 'hidden', position: 'relative', borderRadius: 18, backgroundColor: '#203941' },
  routeLine: { position: 'absolute', width: '60%', height: 130, left: '18%', top: 48, borderTopWidth: 3, borderRightWidth: 3, borderColor: '#5bd3c899', borderTopRightRadius: 80, transform: [{ rotate: '-13deg' }] },
  pin: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: aqua, alignItems: 'center', justifyContent: 'center' },
  pinStart: { left: '14%', top: '23%' },
  pinEnd: { right: '13%', bottom: '22%' },
  busBadge: { position: 'absolute', top: '44%', left: '45%', width: 64, height: 64, borderRadius: 22, backgroundColor: '#f4f8f8', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  cardCaption: { marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardEyebrow: { color: aqua, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  cardTitle: { marginTop: 5, color: '#f4f8f8', fontSize: 21, fontWeight: '800' },
  cardBody: { marginTop: 7, color: muted, fontSize: 15, lineHeight: 23 },
  sectionHeading: { paddingBottom: 22 },
  sectionTitle: { marginTop: 10, color: '#f4f8f8', fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -0.5 },
  featureGrid: { flexDirection: 'row', gap: 16 },
  featureGridNarrow: { flexDirection: 'column' },
  feature: { flex: 1, minHeight: 205, padding: 22, borderRadius: 20, borderWidth: 1, borderColor: line, backgroundColor: panel },
  featureIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#203941', alignItems: 'center', justifyContent: 'center' },
  featureTitle: { marginTop: 17, color: '#f4f8f8', fontSize: 19, fontWeight: '800' },
  featureBody: { marginTop: 9, color: muted, fontSize: 15, lineHeight: 23 },
  notice: { marginTop: 22, padding: 20, borderRadius: 18, borderWidth: 1, borderColor: line, backgroundColor: '#142930', flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  noticeCopy: { flex: 1 },
  noticeTitle: { color: '#f4f8f8', fontSize: 16, fontWeight: '800' },
  noticeBody: { marginTop: 5, color: muted, fontSize: 14, lineHeight: 21 },
  footer: { marginTop: 66, paddingTop: 24, borderTopWidth: 1, borderTopColor: line, flexDirection: 'row', justifyContent: 'space-between', gap: 24 },
  footerBrand: { gap: 5 },
  footerName: { color: '#f4f8f8', fontSize: 17, fontWeight: '800' },
  footerText: { color: '#8fa6ab', fontSize: 14 },
  footerLinks: { alignItems: 'flex-end', gap: 9 },
  footerLink: { color: aqua, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  footerPending: { color: '#8fa6ab', fontSize: 13 },
});
