import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type ContactActionsProps = {
  phoneNumber?: string | null;
  email?: string | null;
  tint: string;
  textColor: string;
  mutedColor: string;
};

async function openContactUrl(url: string) {
  try {
    await Linking.openURL(url);
  } catch (error) {
    console.warn('Could not open contact app:', error);
    Alert.alert('Unable to open contact app', 'Check that a phone, messaging, WhatsApp, or email app is available.');
  }
}

export function ContactActions({ phoneNumber, email, tint, textColor, mutedColor }: ContactActionsProps) {
  const phone = phoneNumber?.trim() ?? '';
  const emailAddress = email?.trim() ?? '';
  const whatsappNumber = phone.replace(/\D/g, '');
  const dialableNumber = phone.replace(/[^+\d]/g, '');
  const hasWhatsAppNumber = /^\+[1-9]\d{7,14}$/.test(phone);

  return (
    <View style={styles.container}>
      {phone ? (
        <>
          <TouchableOpacity accessibilityRole="button" style={[styles.button, { borderColor: tint }]} onPress={() => void openContactUrl(`tel:${dialableNumber}`)}>
            <Text style={[styles.buttonText, { color: tint }]}>Call</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={[styles.button, { borderColor: tint }]} onPress={() => void openContactUrl(`sms:${dialableNumber}`)}>
            <Text style={[styles.buttonText, { color: tint }]}>Text</Text>
          </TouchableOpacity>
          {hasWhatsAppNumber ? (
            <TouchableOpacity accessibilityRole="button" style={[styles.button, { borderColor: tint }]} onPress={() => void openContactUrl(`https://wa.me/${whatsappNumber}`)}>
              <Text style={[styles.buttonText, { color: tint }]}>WhatsApp</Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : null}
      {emailAddress ? (
        <TouchableOpacity accessibilityRole="button" style={[styles.button, { borderColor: tint }]} onPress={() => void openContactUrl(`mailto:${emailAddress}`)}>
          <Text style={[styles.buttonText, { color: tint }]}>Email</Text>
        </TouchableOpacity>
      ) : null}
      {!phone && !emailAddress ? <Text style={[styles.emptyText, { color: mutedColor }]}>Contact details are not available yet.</Text> : null}
      {phone || emailAddress ? <Text style={[styles.detailText, { color: textColor }] }>{phone || emailAddress}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  button: { minHeight: 40, justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14 },
  buttonText: { fontSize: 14, fontWeight: '700' },
  detailText: { width: '100%', fontSize: 13, marginTop: 2 },
  emptyText: { fontSize: 13, marginTop: 4 },
});
