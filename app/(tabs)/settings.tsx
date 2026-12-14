import { Pressable, ScrollView, StyleSheet, Switch, Text, View, TextInput, Alert, KeyboardAvoidingView, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import { useEffect, useState } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { AccordionSection } from '@/components/ui/AccordionSection';
import { SupportContactCard } from '@/components/contact/SupportContactCard';
import { Colors } from '@/constants/Colors';
import { Layout } from '@/constants/Layout';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useThemePreference } from '@/providers/AppearanceProvider';
import { useAuthContext } from '@/providers/AuthProvider';
import { useDistanceUnit } from '@/providers/UnitProvider';
import { DistanceUnit } from '@/utils/units';
import { promoteToAdminSecure } from '@/services/adminPromotion';
import { finishDeletedAccountSession } from '@/services/accountDeletion';
import { auth, functions } from '@/services/firebase';
import { httpsCallable } from 'firebase/functions';
import { EmailAuthProvider, getIdTokenResult, reauthenticateWithCredential } from 'firebase/auth';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SignOutButton } from '@/components/ui/SignOutButton';

const APPEARANCE_OPTIONS = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
] as const;

const UNIT_OPTIONS = [
  { label: 'Kilometers', value: 'km' },
  { label: 'Miles', value: 'mi' },
] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const { preference, setPreference } = useThemePreference();
  const { profile, primaryService, reloadProfile } = useAuthContext();
  const { unit, ready: unitReady, setUnit } = useDistanceUnit();
  const [isSavingUnit, setIsSavingUnit] = useState(false);
  const [adminCode, setAdminCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [isPromotingToAdmin, setIsPromotingToAdmin] = useState(false);
  const [adminClaimVerified, setAdminClaimVerified] = useState(false);
  const [isRebuildingAccessMaps, setIsRebuildingAccessMaps] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({
    tripUpdates: true,
    delayAlerts: true,
    weeklySummary: false,
  });
  const [loadedNotificationPreferencesFor, setLoadedNotificationPreferencesFor] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= Layout.desktopBreakpoint;
  const isLoadingNotificationPreferences = !profile?.id || loadedNotificationPreferencesFor !== profile.id;
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';
  const theme = Colors[colorScheme];
  const palette = {
    screenBg: theme.background,
    heroBg: theme.surfaceMuted,
    cardBg: theme.surface,
    border: theme.border,
    textStrong: theme.text,
    textMuted: theme.icon,
    textSubtle: theme.icon,
    segmentBg: theme.surfaceMuted,
    segmentActive: isDark ? theme.border : theme.text,
    toggleTrack: isDark ? theme.border : theme.surfaceMuted,
  };
  const isProfileAdmin = profile?.role === 'admin' || profile?.schoolRole === 'admin';

  useEffect(() => {
    let active = true;
    const userId = profile?.id;
    if (!userId) return;
    Promise.all([
      AsyncStorage.getItem(`settings:trip-updates:${userId}`),
      AsyncStorage.getItem(`settings:delay-alerts:${userId}`),
      AsyncStorage.getItem(`settings:weekly-summary:${userId}`),
    ])
      .then(([tripUpdates, delayAlerts, weeklySummary]) => {
        if (active) setNotificationPreferences({
          tripUpdates: tripUpdates == null ? true : tripUpdates === 'true',
          delayAlerts: delayAlerts == null ? true : delayAlerts === 'true',
          weeklySummary: weeklySummary === 'true',
        });
      })
      .catch((error) => {
        console.warn('Could not load notification preferences:', error);
        if (active) setNotificationPreferences({ tripUpdates: true, delayAlerts: true, weeklySummary: false });
      })
      .finally(() => {
        if (active) setLoadedNotificationPreferencesFor(userId);
      });

    return () => { active = false; };
  }, [profile?.id]);

  const handleNotificationPreferenceChange = async (key: keyof typeof notificationPreferences, enabled: boolean) => {
    const userId = profile?.id;
    if (!userId) return;
    const previousPreferences = notificationPreferences;
    setNotificationPreferences((current) => ({ ...current, [key]: enabled }));
    const storageKey = key === 'weeklySummary' ? 'weekly-summary' : key === 'tripUpdates' ? 'trip-updates' : 'delay-alerts';
    try {
      await AsyncStorage.setItem(`settings:${storageKey}:${userId}`, String(enabled));
    } catch (error) {
      console.warn(`Could not save ${storageKey} preference:`, error);
      setNotificationPreferences(previousPreferences);
      Alert.alert('Could not save setting', 'Please try again.');
    }
  };

  const handleUnitChange = async (nextUnit: DistanceUnit) => {
    if (!unitReady || isSavingUnit || nextUnit === unit) return;
    setIsSavingUnit(true);
    try {
      await setUnit(nextUnit);
    } catch (error) {
      console.warn('Could not save distance units:', error);
      Alert.alert('Could not save units', 'Please try again.');
    } finally {
      setIsSavingUnit(false);
    }
  };

  const handleDeleteAccount = async () => {
    const user = auth.currentUser;
    if (!user?.email || !deletePassword || isDeletingAccount) return;
    setIsDeletingAccount(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, deletePassword);
      await reauthenticateWithCredential(user, credential);
      await user.getIdToken(true);
      const deleteAccount = httpsCallable(functions, 'deleteMyAccount');
      await deleteAccount();
      setDeletePassword('');
      const cleanupFailed = await finishDeletedAccountSession(user.uid);
      if (cleanupFailed) {
        Alert.alert(
          'Account deleted',
          'Your account was deleted, but this device could not finish cleanup. Restart the app and contact support if needed.'
        );
      }
      router.replace('/(auth)/login');
    } catch (error) {
      console.error('Account deletion failed:', error);
      Alert.alert(
        'Could not delete account',
        error instanceof Error ? error.message : 'Please check your password and connection, then try again.'
      );
    } finally {
      setIsDeletingAccount(false);
    }
  };

  /**
   * Admin promotion is verified by the callable Cloud Function.
   */
  const handlePromoteToAdmin = async () => {
    if (!isProfileAdmin && !adminCode.trim()) {
      Alert.alert('Empty Code', 'Please enter an admin promotion code.');
      return;
    }

    if (!profile) {
      Alert.alert('Error', 'User profile not found');
      return;
    }

    // Prevent double submission
    if (isPromotingToAdmin) {
      return;
    }

    setIsPromotingToAdmin(true);

    try {
      // Existing server-approved admins can restore their custom claim without
      // re-entering the promotion secret. New promotions still require it.
      const result = await promoteToAdminSecure(isProfileAdmin ? '' : adminCode);

      if (result.success) {
        const user = auth.currentUser;
        if (!user) throw new Error('Your sign-in session ended. Sign in again and retry.');
        const tokenResult = await getIdTokenResult(user, true);
        if (tokenResult.claims.role !== 'admin') {
          setAdminClaimVerified(false);
          throw new Error('The server did not return the admin access claim. Please retry once, then contact support if it continues.');
        }
        setAdminClaimVerified(true);
        await reloadProfile().catch((refreshError) => {
          console.warn('Admin access was refreshed, but the profile could not refresh:', refreshError);
        });
        Alert.alert('Admin access ready', 'Secure admin access is refreshed. You can now sync existing Firebase access.');
        setAdminCode('');
        setShowAdminCode(false);
      } else {
        // Validation failed (invalid code, already admin, etc.)
        Alert.alert('Promotion Failed', result.error || 'Could not promote to admin.');
      }
    } catch (error: any) {
      console.error('Admin promotion error:', error);
      Alert.alert('Could not refresh admin access', error instanceof Error ? error.message : 'Check your connection and try again.');
    } finally {
      setIsPromotingToAdmin(false);
    }
  };

  const handleRebuildAccessMaps = async () => {
    setIsRebuildingAccessMaps(true);
    try {
      const rebuild = httpsCallable(functions, 'rebuildRealtimeAccessMaps');
      const result = await rebuild();
      const counts = result.data as { buses?: number; parents?: number; drivers?: number };
      Alert.alert(
        'Access maps updated',
        `Synced ${counts.buses ?? 0} buses, ${counts.parents ?? 0} parents, and ${counts.drivers ?? 0} drivers.`
      );
    } catch (error) {
      Alert.alert(
        'Sync failed',
        error instanceof Error ? error.message : 'Could not rebuild access maps.'
      );
    } finally {
      setIsRebuildingAccessMaps(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: palette.screenBg }]}>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.select({ ios: 'padding', android: undefined })}>
      <ScrollView
        style={{ backgroundColor: palette.screenBg }}
        contentContainerStyle={[styles.container, isWideWeb && styles.webContainer]}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled">
      <ThemedView style={[styles.hero, { backgroundColor: palette.heroBg }]}>
        <ThemedText type="title">Settings</ThemedText>
        <ThemedText type="default" style={{ color: palette.textMuted }}>
          Manage appearance, notifications, and other preferences.
        </ThemedText>
      </ThemedView>

      <Pressable
        onPress={() => router.push('/(auth)/select-service')}
        accessibilityRole="button"
        accessibilityLabel="Switch between School Transport and Travel services"
        style={[styles.switchServiceCard, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
        <View style={[styles.switchServiceIcon, { backgroundColor: `${theme.tint}18` }]}>
          <MaterialIcons name="swap-horiz" size={22} color={theme.tint} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.switchServiceTitle, { color: palette.textStrong }]}>Switch service</Text>
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>
            Currently using {primaryService === 'travel' ? 'Austangel Travel' : 'School Transport'}
          </Text>
        </View>
        <MaterialIcons name="chevron-right" size={24} color={palette.textMuted} />
      </Pressable>

      <ThemedView style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
        <ThemedText type="subtitle">Appearance</ThemedText>
        <View style={[styles.segmented, { backgroundColor: palette.segmentBg }]}>
          {APPEARANCE_OPTIONS.map((option) => {
            const isActive = preference === option.value;
            return (
              <Pressable
                key={option.value}
                style={[
                  styles.segment,
                  isActive ? { backgroundColor: palette.segmentActive } : null,
                ]}
                onPress={() => setPreference(option.value)}
                accessibilityRole="button"
                accessibilityLabel={`Use ${option.label} theme`}
                hitSlop={8}>
                <Text
                  style={[
                    styles.segmentText,
                    { color: palette.textSubtle },
                    isActive ? { color: isDark ? theme.text : theme.surface } : null,
                  ]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: palette.textSubtle }}>
          Choose light, dark, or follow your device setting.
        </Text>
      </ThemedView>

      <ThemedView style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
        <ThemedText type="subtitle">Units</ThemedText>
        <View style={[styles.segmented, { backgroundColor: palette.segmentBg }]}>
          {UNIT_OPTIONS.map((option) => {
            const isActive = unit === option.value;
            return (
              <Pressable
                key={option.value}
                style={[
                  styles.segment,
                  isActive ? { backgroundColor: palette.segmentActive } : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Use ${option.label}`}
                accessibilityState={{ selected: isActive, disabled: !unitReady || isSavingUnit }}
                disabled={!unitReady || isSavingUnit}
                hitSlop={8}
                onPress={() => void handleUnitChange(option.value)}>
                <Text
                  style={[
                    styles.segmentText,
                    { color: palette.textSubtle },
                    isActive ? { color: isDark ? theme.text : theme.surface } : null,
                  ]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: palette.textSubtle }}>
          Distance and speed units are saved on this device.
        </Text>
      </ThemedView>

      <AccordionSection title="Notifications" subtitle="Manage your alerts and updates" icon="notifications-none" borderColor={palette.border} backgroundColor={palette.cardBg} textColor={palette.textStrong} mutedColor={palette.textMuted} tintColor={theme.tint}>
        <View style={styles.settingRow}>
          <Text style={[styles.settingLabel, { color: palette.textStrong }]}>Trip updates</Text>
          <Switch
            trackColor={{ false: palette.toggleTrack, true: theme.tint }}
            value={notificationPreferences.tripUpdates}
            onValueChange={(enabled) => handleNotificationPreferenceChange('tripUpdates', enabled)}
            disabled={isLoadingNotificationPreferences || !profile?.id}
            accessibilityLabel="Toggle trip updates"
            accessibilityState={{ checked: notificationPreferences.tripUpdates, disabled: isLoadingNotificationPreferences || !profile?.id }}
          />
        </View>
        <View style={styles.settingRow}>
          <Text style={[styles.settingLabel, { color: palette.textStrong }]}>Delay alerts</Text>
          <Switch
            trackColor={{ false: palette.toggleTrack, true: theme.tint }}
            value={notificationPreferences.delayAlerts}
            onValueChange={(enabled) => handleNotificationPreferenceChange('delayAlerts', enabled)}
            disabled={isLoadingNotificationPreferences || !profile?.id}
            accessibilityLabel="Toggle delay alerts"
            accessibilityState={{ checked: notificationPreferences.delayAlerts, disabled: isLoadingNotificationPreferences || !profile?.id }}
          />
        </View>
        <View style={styles.settingRow}>
          <Text style={[styles.settingLabel, { color: palette.textStrong }]}>Weekly summary</Text>
          <Switch
            trackColor={{ false: palette.toggleTrack, true: theme.tint }}
            value={notificationPreferences.weeklySummary}
            onValueChange={(enabled) => handleNotificationPreferenceChange('weeklySummary', enabled)}
            disabled={isLoadingNotificationPreferences || !profile?.id}
            accessibilityLabel="Toggle weekly summary"
            accessibilityState={{ checked: notificationPreferences.weeklySummary, disabled: isLoadingNotificationPreferences || !profile?.id }}
          />
        </View>
        <Text style={{ color: palette.textSubtle, fontSize: 12 }}>
          Preferences are saved on this device. Push and weekly summary delivery are not active yet.
        </Text>
      </AccordionSection>

      <AccordionSection title="Account" subtitle="Profile, permissions & access" icon="manage-accounts" borderColor={palette.border} backgroundColor={palette.cardBg} textColor={palette.textStrong} mutedColor={palette.textMuted} tintColor={theme.tint}>
        <Text style={{ color: palette.textMuted }}>
          Email: {profile?.email}
        </Text>
        <Text style={{ color: palette.textMuted }}>
          Current Role: <Text style={{ fontWeight: '700', color: palette.textStrong }}>{profile?.role}</Text>
        </Text>
        {primaryService === 'school' && (
          <View style={{ marginTop: 12, gap: 10 }}>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              {isProfileAdmin
                ? 'Your admin profile is already approved. Refresh secure server access without an admin code.'
                : 'Have an admin code? Enter it below to request admin access.'}
            </Text>
            {!isProfileAdmin && (
              <View style={[styles.adminCodeInput, { borderColor: palette.border, backgroundColor: theme.background }]}>
                <TextInput
                  placeholder="Enter admin code"
                  secureTextEntry={!showAdminCode}
                  value={adminCode}
                  onChangeText={setAdminCode}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  style={[styles.input, { color: palette.textStrong }]}
                  placeholderTextColor={palette.textMuted}
                />
                <Pressable
                  onPress={() => setShowAdminCode(!showAdminCode)}
                  style={{ padding: 8 }}>
                  <MaterialIcons
                    name={showAdminCode ? 'visibility-off' : 'visibility'}
                    size={18}
                    color={palette.textMuted}
                  />
                </Pressable>
              </View>
            )}
            <Pressable
              style={[styles.adminButton, { backgroundColor: isPromotingToAdmin ? '#94a3b8' : theme.tint }]}
              onPress={handlePromoteToAdmin}
              disabled={isPromotingToAdmin}
              accessibilityRole="button">
              {isPromotingToAdmin ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.adminButtonText}>
                  {isProfileAdmin ? 'Refresh Admin Access' : 'Verify & Promote to Admin'}
                </Text>
              )}
            </Pressable>
          </View>
        )}
        {isProfileAdmin && (
          <View style={{ marginTop: 8, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MaterialIcons name={adminClaimVerified ? 'verified' : 'info-outline'} size={16} color={adminClaimVerified ? '#16a34a' : '#d97706'} />
              <Text style={{ color: adminClaimVerified ? '#16a34a' : '#d97706', fontWeight: '600', fontSize: 13 }}>
                {adminClaimVerified ? 'Secure Admin Access Ready' : 'Admin profile found · refresh access above'}
              </Text>
            </View>
            <Pressable
              style={[styles.adminButton, { backgroundColor: theme.tint }]}
              onPress={handleRebuildAccessMaps}
              disabled={isRebuildingAccessMaps}
              accessibilityRole="button">
              <Text style={styles.adminButtonText}>
                {isRebuildingAccessMaps ? 'Syncing access maps…' : 'Sync Existing Firebase Access'}
              </Text>
            </Pressable>
          </View>
        )}
        <SignOutButton />
        <Pressable
          onPress={() => router.push('/privacy')}
          accessibilityRole="link"
          style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ color: theme.tint, textDecorationLine: 'underline', fontWeight: '600' }}>Read the privacy notice</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/terms')}
          accessibilityRole="link"
          style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ color: theme.tint, textDecorationLine: 'underline', fontWeight: '600' }}>Read the terms of service</Text>
        </Pressable>
        <View style={[styles.deleteAccountCard, { borderColor: '#b91c1c' }]}>
          <Text style={{ color: '#b91c1c', fontSize: 16, fontWeight: '700' }}>Delete account</Text>
          <Text style={{ color: palette.textMuted, lineHeight: 20 }}>
            Permanently deletes your sign-in and account profile, saved pickup, child roster entries, driver profile, and this device’s account-specific notification settings. Completed passenger booking records are deleted. Check-in events may remain after identifying details, coordinates, and notes are removed; some trip or payment-provider records may also remain. Active trips must be finished or cancelled first. This cannot be undone.
          </Text>
          {isProfileAdmin && (
            <Text style={{ color: '#b91c1c', lineHeight: 20 }}>
              Administrator accounts must have access transferred before deletion. Contact the service owner to arrange that safely.
            </Text>
          )}
          {!showDeleteAccount ? (
            <Pressable
              style={[styles.deleteAccountButton, { borderColor: '#b91c1c' }]}
              onPress={() => setShowDeleteAccount(true)}
              accessibilityRole="button">
              <Text style={{ color: '#b91c1c', fontWeight: '700' }}>Continue to account deletion</Text>
            </Pressable>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={{ color: palette.textMuted }}>
                Confirm your identity by entering your Austangel account password.
              </Text>
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                placeholder="Account password"
                placeholderTextColor={palette.textMuted}
                editable={!isDeletingAccount}
                style={[styles.input, styles.deletePasswordInput, { color: palette.textStrong, borderColor: palette.border, backgroundColor: theme.background }]}
                accessibilityLabel="Account password for deletion confirmation"
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable
                  style={[styles.deleteAccountButton, { borderColor: palette.border, flex: 1 }]}
                  onPress={() => { setShowDeleteAccount(false); setDeletePassword(''); }}
                  disabled={isDeletingAccount}>
                  <Text style={{ color: palette.textStrong, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.deleteAccountButton, { backgroundColor: '#b91c1c', borderColor: '#b91c1c', flex: 1, opacity: isDeletingAccount || !deletePassword ? 0.6 : 1 }]}
                  onPress={handleDeleteAccount}
                  disabled={isDeletingAccount || !deletePassword}
                  accessibilityRole="button">
                  {isDeletingAccount ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Permanently delete</Text>}
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </AccordionSection>

      <SupportContactCard
        backgroundColor={palette.cardBg}
        borderColor={palette.border}
        textColor={palette.textStrong}
        mutedColor={palette.textMuted}
        tint={theme.tint}
      />

      {__DEV__ ? (
        <AccordionSection title="Developer" subtitle="Diagnostics and development tools" icon="build-circle" borderColor={palette.border} backgroundColor={palette.cardBg} textColor={palette.textStrong} mutedColor={palette.textMuted} tintColor={theme.tint}>
          <Text style={{ color: palette.textMuted }}>
            Trigger the global error screen to verify it renders correctly.
          </Text>
          <Pressable
            style={[styles.devButton, { backgroundColor: theme.tint }]}
            onPress={() => {
              throw new Error('Test: global error boundary');
            }}
            accessibilityRole="button"
            accessibilityLabel="Trigger global error screen">
            <Text style={styles.devButtonText}>Test error screen</Text>
          </Pressable>
        </AccordionSection>
      ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: {
    width: '100%',
    alignSelf: 'center',
    maxWidth: 920,
    padding: 18,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 14,
  },
  webContainer: { paddingTop: 40, paddingHorizontal: 28, paddingBottom: 48 },
  hero: {
    padding: 20,
    borderRadius: 18,
    gap: 6,
  },
  switchServiceCard: {
    minHeight: 72,
    borderRadius: Layout.radius.card,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchServiceIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  switchServiceTitle: { fontSize: 15, fontWeight: '700' },
  card: {
    padding: 14,
    borderRadius: Layout.radius.card,
    borderWidth: 1,
    gap: 10,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 4,
    gap: 6,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  settingLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  devButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginTop: 4,
  },
  devButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  adminCodeInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  input: {
    flex: 1,
    fontSize: 14,
  },
  adminButton: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  adminButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  deleteAccountCard: {
    marginTop: 18,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
  },
  deleteAccountButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePasswordInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
});
