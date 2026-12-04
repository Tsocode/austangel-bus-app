import Constants from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';

import { ContactActions } from '@/components/contact/ContactActions';

type Props = {
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  mutedColor: string;
  tint: string;
};

export function SupportContactCard({ backgroundColor, borderColor, textColor, mutedColor, tint }: Props) {
  const extra = Constants.expoConfig?.extra ?? {};
  const supportEmail = typeof extra.expoPublicSupportEmail === 'string' ? extra.expoPublicSupportEmail : '';
  const supportPhone = typeof extra.expoPublicSupportPhone === 'string' ? extra.expoPublicSupportPhone : '';

  return (
    <View style={[styles.card, { backgroundColor, borderColor }]}>
      <Text style={[styles.title, { color: textColor }]}>Contact Austangel support</Text>
      <Text style={[styles.description, { color: mutedColor }]}>For account, trip, or tracking help, contact the app administrator.</Text>
      {supportEmail || supportPhone ? (
        <ContactActions phoneNumber={supportPhone} email={supportEmail} tint={tint} textColor={textColor} mutedColor={mutedColor} />
      ) : (
        <Text style={[styles.notConfigured, { color: mutedColor }]}>Support contact details have not been configured yet.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 20, padding: 20, gap: 6 },
  title: { fontSize: 18, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 20 },
  notConfigured: { fontSize: 13, marginTop: 8 },
});
