import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { normalizePhone, registrationSchema } from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Banner,
  Button,
  Card,
  Chip,
  Screen,
  SectionTitle,
  SelectField,
  TextArea,
  TextField,
  colors,
  errorMessage,
  radius,
  spacing,
  typography,
  useAuthStore,
  useCrops,
  useToast,
  useVillages,
} from '@agriconnect/mobile-ui';

export default function RegisterScreen() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ phone?: string }>();
  const setProfile = useAuthStore((s) => s.setProfile);
  const villages = useVillages();
  const crops = useCrops();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(normalizePhone(params.phone ?? ''));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [villageId, setVillageId] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [cropIds, setCropIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const villageOptions = useMemo(
    () =>
      (villages.data ?? [])
        .filter((v) => v.is_active)
        .map((v) => ({ label: v.name, value: v.id, hint: `${v.taluka}, ${v.district} · ${v.pincode}${v.channel_partner ? ` · CP: ${v.channel_partner.full_name}` : ''}` })),
    [villages.data],
  );

  if (!phone) return <Redirect href={'/login' as Href} />;

  const toggleCrop = (id: string) => setCropIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const submit = async () => {
    const fullNameValue = fullName.trim();
    const emailValue = email.trim();
    const parsed = registrationSchema.safeParse({
      full_name: fullName,
      phone,
      email: emailValue,
      village_id: villageId,
      address,
      pincode,
      photo_url: null,
    });
    const map: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
    }
    if (!emailValue) map.email = 'Email is required to create your password login';
    if (password.length < 6) map.password = 'Password must be at least 6 characters';
    else if (password.length > 72) map.password = 'Password must be at most 72 characters';
    if (Object.keys(map).length) {
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const profile = await getApi().auth.registerFarmerAccount({
        full_name: fullNameValue,
        phone: normalizePhone(phone),
        email: emailValue,
        password,
        village_id: villageId,
        address: address.trim(),
        pincode,
        crop_ids: cropIds,
      });
      setProfile(profile);
      toast(
        'Welcome to AgriConnect! You are signed in — use your email + password or mobile OTP next time.',
        'success',
      );
      router.replace('/(tabs)' as Href);
    } catch (e) {
      setBanner(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.head}>
        <Pressable onPress={() => router.replace('/login' as Href)} hitSlop={10} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={typography.h2}>Create your farmer profile</Text>
          <View style={styles.verifiedRow}>
            <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
            <Text style={styles.verifiedText}>Mobile +91 {phone} verified</Text>
          </View>
        </View>
      </View>

      {banner ? <Banner tone="danger" title="Could not register" message={banner} /> : null}

      <SectionTitle title="Personal details" icon="person-outline" style={{ marginTop: spacing.md }} />
      <Card>
        <TextField label="Full name" required icon="person-outline" value={fullName} onChangeText={setFullName} placeholder="e.g. Ramesh Shinde" error={errors.full_name} autoCapitalize="words" />
        <TextField label="Mobile number" value={phone} editable={false} icon="call-outline" containerStyle={{ marginBottom: 0 }} />
      </Card>

      <SectionTitle title="Farm details" icon="home-outline" />
      <Card>
        <SelectField
          label="Village"
          required
          value={villageId}
          options={villageOptions}
          onChange={(v) => {
            setVillageId(v);
            const found = (villages.data ?? []).find((x) => x.id === v);
            if (found && !pincode) setPincode(found.pincode);
          }}
          placeholder={villages.isLoading ? 'Loading villages…' : 'Select your village'}
          error={errors.village_id}
          hint="Your channel partner and agronomist are mapped automatically from your village."
          searchable
        />
        <TextArea label="Address" required value={address} onChangeText={setAddress} placeholder="House / Gat number, landmark, post office" error={errors.address} />
        <TextField label="Pincode" required icon="navigate-outline" value={pincode} onChangeText={(t) => setPincode(t.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholder="6-digit pincode" error={errors.pincode} containerStyle={{ marginBottom: 0 }} />
      </Card>

      <SectionTitle title="Login credentials" icon="lock-closed-outline" />
      <Card>
        <TextField
          label="Email"
          required
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="you@example.com"
          error={errors.email}
          hint="You will sign in with this email and password."
        />
        <TextField
          label="Create password"
          required
          icon="lock-closed-outline"
          value={password}
          onChangeText={setPassword}
          placeholder="Minimum 6 characters"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.password}
          hint="You can also sign in later with your mobile number + OTP."
          containerStyle={{ marginBottom: 0 }}
        />
      </Card>

      <SectionTitle title="Crops grown this season" icon="leaf-outline" />
      <Text style={[typography.small, { marginBottom: 10 }]}>Optional — helps your agronomist support you better.</Text>
      <View style={styles.chips}>
        {(crops.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} icon="leaf-outline" selected={cropIds.includes(c.id)} onPress={() => toggleCrop(c.id)} />
        ))}
      </View>

      <Button title="Create profile & continue" icon="checkmark-circle-outline" size="lg" onPress={submit} loading={busy} style={{ marginTop: spacing.xl }} />
      <View style={styles.secureNote}>
        <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
        <Text style={[typography.small, { flex: 1 }]}>
          Your details are stored securely in Supabase and used for orders and advisory support.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: spacing.sm, marginBottom: spacing.sm },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  verifiedText: { fontSize: 12.5, fontWeight: '700', color: colors.primaryDark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  secureNote: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 6, marginTop: 14, paddingHorizontal: 8 },
});
