import React, { useMemo, useState } from 'react';
import {Pressable, Text, View} from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  MOCK_OTP,
  MOBILE_ROLES,
  ROLE_LABELS,
  dashboardRouteForRole,
  mobileRegistrationSchema,
  normalizePhone,
  otpSchema,
  phoneSchema,
  type MobileRole,
  type ColorTokens
} from '@agriconnect/shared';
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
  shadowSoft,
  spacing,
  typography,
  useAuthStore,
  useCrops,
  useToast,
  useVillages,
  useThemeStyles,
  defineStyles
} from '@/ui';

const ROLE_HINTS: Record<MobileRole, string> = {
  farmer: 'Buy inputs on COD, follow your crop calendar and ask experts for advice.',
  agronomist: 'Visit assigned villages, resolve farmer queries and recommend products.',
  channel_partner: 'Manage farmers, deliver COD orders and track your commissions.',
};

const ROLE_NOTES: Record<MobileRole, string> = {
  farmer: 'Your village maps you to your Channel Partner and agronomist automatically.',
  agronomist: 'Your account is active right away. The branch admin assigns up to 6 villages to you after registration.',
  channel_partner: 'Your account is active right away. The branch admin assigns your villages after registration.',
};

export default function RegisterScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ phone?: string }>();
  const setProfile = useAuthStore((s) => s.setProfile);
  const villages = useVillages();
  const crops = useCrops();

  const verifiedPhone = normalizePhone(params.phone ?? '');
  const [role, setRole] = useState<MobileRole>('farmer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(verifiedPhone);
  const [phoneVerified, setPhoneVerified] = useState(verifiedPhone.length === 10);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [villageId, setVillageId] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [cropIds, setCropIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);

  // BRD: public self-registration is for farmers only. Agronomist and Channel Partner
  // accounts are provisioned by the branch admin. To restore all three roles, use:
  // MOBILE_ROLES.map((value) => ({ label: ROLE_LABELS[value], value, hint: ROLE_HINTS[value] }))
  const roleOptions = useMemo(
    () => [
      { label: ROLE_LABELS.farmer, value: 'farmer' as MobileRole, hint: ROLE_HINTS.farmer },
      // { label: ROLE_LABELS.agronomist, value: 'agronomist' as MobileRole, hint: ROLE_HINTS.agronomist },
      // { label: ROLE_LABELS.channel_partner, value: 'channel_partner' as MobileRole, hint: ROLE_HINTS.channel_partner },
    ],
    [],
  );
  const villageOptions = useMemo(
    () =>
      (villages.data ?? [])
        .filter((v) => v.is_active)
        .map((v) => ({ label: v.name, value: v.id, hint: `${v.taluka}, ${v.district} · ${v.pincode}${v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ''}` })),
    [villages.data],
  );

  const toggleCrop = (id: string) => setCropIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const chooseRole = (value: string) => {
    setRole(value as MobileRole);
    setErrors({});
    setBanner(null);
  };

  const ACCOUNT_EXISTS_MSG = 'This mobile number already has an account. Please sign in instead.';
  const showAccountExists = () => {
    setOtpSent(false);
    setOtpInfo(null);
    setBanner(ACCOUNT_EXISTS_MSG);
    setErrors({ phone: ACCOUNT_EXISTS_MSG });
    toast(ACCOUNT_EXISTS_MSG, 'error');
  };

  /** Direct visitors (without the Login OTP redirect) must verify their number here. */
  const sendPhoneOtp = async () => {
    const parsed = phoneSchema.safeParse({ phone });
    if (!parsed.success) {
      setErrors({ phone: parsed.error.issues[0]?.message ?? 'Enter a valid mobile number' });
      return;
    }
    setErrors({});
    setBanner(null);
    const normalized = normalizePhone(phone);
    setPhone(normalized);
    setOtpBusy(true);
    try {
      // Lookup does NOT create a session — avoid signing into an existing account.
      const lookup = await getApi().auth.lookupUserProfileByPhone(normalized);
      if (lookup.exists) {
        showAccountExists();
        return;
      }
      setOtpCode('');
      setOtpInfo(`Use verification code ${MOCK_OTP} to verify your mobile number.`);
      setOtpSent(true);
    } catch (e) {
      setBanner(errorMessage(e));
    } finally {
      setOtpBusy(false);
    }
  };

  const verifyPhoneOtp = async () => {
    const parsed = otpSchema.safeParse({ code: otpCode });
    if (!parsed.success) {
      setErrors({ code: parsed.error.issues[0]?.message ?? 'Enter the 6-digit OTP' });
      return;
    }
    setErrors({});
    setBanner(null);
    const normalized = normalizePhone(phone);
    setOtpBusy(true);
    try {
      // Guard again before calling the OTP login endpoint.
      const lookup = await getApi().auth.lookupUserProfileByPhone(normalized);
      if (lookup.exists) {
        showAccountExists();
        return;
      }
      const result = await getApi().auth.verifyPhoneOtpCode(normalized, parsed.data.code);
      if (!result.needsRegistration && result.profile) {
        // Fallback for a race: clear any session minted by the OTP endpoint.
        await getApi().auth.signOutCurrentSession().catch(() => undefined);
        showAccountExists();
        return;
      }
      setPhoneVerified(true);
      setOtpSent(false);
      setOtpCode('');
      setOtpInfo(null);
      toast('Mobile number verified', 'success');
    } catch (e) {
      setErrors({ code: errorMessage(e) });
    } finally {
      setOtpBusy(false);
    }
  };

  const submit = async () => {
    if (!phoneVerified) {
      setErrors({ phone: 'Verify your mobile number with OTP before creating an account.' });
      return;
    }
    const fullNameValue = fullName.trim();
    const emailValue = email.trim();
    const parsed = mobileRegistrationSchema.safeParse({
      role,
      full_name: fullNameValue,
      phone,
      email: emailValue,
      password,
      village_id: role === 'farmer' ? villageId : '',
      address: role === 'farmer' ? address : '',
      pincode: role === 'farmer' ? pincode : '',
      photo_url: null,
      crop_ids: role === 'farmer' ? cropIds : [],
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!map[key]) map[key] = issue.message;
      }
      setErrors(map);
      setBanner('Please check the highlighted fields and try again.');
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const profile = await getApi().auth.registerMobileAccount({
        role,
        full_name: fullNameValue,
        phone: normalizePhone(phone),
        email: emailValue,
        password,
        ...(role === 'farmer'
          ? { village_id: villageId, address: address.trim(), pincode, crop_ids: cropIds }
          : {}),
        photo_url: null,
      });
      setProfile(profile);
      toast(
        profile.role === 'farmer'
          ? 'Welcome to Agri Connect! Your farmer profile is ready.'
          : `Welcome to Agri Connect! Your ${ROLE_LABELS[profile.role].toLowerCase()} account is active — the branch admin will assign your villages shortly.`,
        'success',
      );
      const route = dashboardRouteForRole(profile.role);
      if (route) router.replace(route as Href);
    } catch (e) {
      setBanner(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={styles.head}>
        <Pressable onPress={() => router.replace('/Login' as Href)} hitSlop={10} style={({ pressed }) => [styles.back, pressed && { opacity: 0.82 }]} accessibilityLabel="Back to sign in">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={typography.h2}>Create your account</Text>
          {phoneVerified ? (
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
              <Text style={styles.verifiedText}>Mobile +91 {phone} verified</Text>
            </View>
          ) : (
            <Text style={[typography.small, { marginTop: 4 }]}>Fill in your farmer details to get started.</Text>
          )}
        </View>
      </View>

      {otpInfo ? <Banner tone="info" message={otpInfo} /> : null}
      {banner ? <Banner tone="danger" title="Could not register" message={banner} /> : null}

      <SectionTitle title="Account type" icon="people-outline" style={{ marginTop: spacing.md }} />
      <Card>
        <SelectField
          label="Register as"
          icon="person-outline"
          required
          value={role}
          options={roleOptions}
          onChange={chooseRole}
          error={errors.role}
          containerStyle={{ marginBottom: 8 }}
        />
        <Text style={typography.small}>{ROLE_NOTES[role]}</Text>
      </Card>

      {role !== 'farmer' ? (
        <Banner
          tone="info"
          title="Villages are assigned by the branch admin"
          message="You can sign in immediately after registering. Your dashboard stays ready; farmers, visits and orders appear once the branch admin assigns your villages."
        />
      ) : null}

      <SectionTitle title="Personal details" icon="person-outline" />
      <Card>
        <TextField
          label="Full name"
          required
          icon="person-outline"
          value={fullName}
          onChangeText={(t) => { setFullName(t); if (errors.full_name) setErrors((e) => ({ ...e, full_name: '' })); }}
          placeholder="e.g. Ramesh Shinde"
          error={errors.full_name}
          autoCapitalize="words"
        />
        <TextField
          label="Mobile number"
          required
          icon="call-outline"
          value={phone}
          editable={!phoneVerified}
          onChangeText={(t) => { setPhone(t.replace(/[^0-9]/g, '').slice(0, 10)); if (errors.phone) setErrors((e) => ({ ...e, phone: '' })); if (banner) setBanner(null); }}
          placeholder="10-digit mobile number"
          keyboardType="number-pad"
          maxLength={10}
          error={errors.phone}
          hint={phoneVerified ? undefined : 'We will send a one-time code to verify this number.'}
          containerStyle={{ marginBottom: phoneVerified ? 4 : spacing.md }}
        />
        {phoneVerified ? (
          <View style={styles.changeRow}>
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
              <Text style={styles.verifiedText}>Number verified</Text>
            </View>
            <Pressable
              onPress={() => { setPhoneVerified(false); setOtpSent(false); setOtpCode(''); setBanner(null); setOtpInfo(null); setErrors({}); }}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.changeLink}>Change number</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.otpBox}>
            {otpSent ? (
              <>
                <TextField
                  label="Verification code (OTP)"
                  required
                  icon="key-outline"
                  value={otpCode}
                  onChangeText={(t) => { setOtpCode(t.replace(/[^0-9]/g, '').slice(0, 6)); if (errors.code) setErrors((e) => ({ ...e, code: '' })); }}
                  placeholder="6-digit code"
                  keyboardType="number-pad"
                  maxLength={6}
                  error={errors.code}
                  containerStyle={{ marginBottom: spacing.sm }}
                />
                <Button title="Verify mobile number" icon="checkmark-circle-outline" size="sm" loading={otpBusy} onPress={() => void verifyPhoneOtp()} />
                <Pressable
                  onPress={() => { setOtpSent(false); setOtpCode(''); setBanner(null); setOtpInfo(null); }}
                  hitSlop={8}
                  style={{ alignSelf: 'center', marginTop: 10 }}
                  accessibilityRole="button"
                >
                  <Text style={styles.changeLink}>Use a different number</Text>
                </Pressable>
              </>
            ) : (
              <Button
                title="Send OTP"
                icon="chatbubble-ellipses-outline"
                variant="secondary"
                size="sm"
                disabled={phone.length !== 10}
                loading={otpBusy}
                onPress={() => void sendPhoneOtp()}
              />
            )}
          </View>
        )}
      </Card>

      {role === 'farmer' ? (
        <>
          <SectionTitle title="Farm details" icon="home-outline" />
          <Card>
            <SelectField
              label="Village"
              icon="location-outline"
              required
              value={villageId}
              options={villageOptions}
              onChange={(v) => {
                setVillageId(v);
                if (errors.village_id) setErrors((e) => ({ ...e, village_id: '' }));
                const found = (villages.data ?? []).find((x) => x.id === v);
                if (found && !pincode) setPincode(found.pincode);
              }}
              placeholder={villages.isLoading ? 'Loading villages…' : 'Select your village'}
              error={errors.village_id}
              hint="Your Channel Partner and agronomist are mapped automatically from your village."
              searchable
            />
            <TextArea
              label="Address"
              required
              value={address}
              onChangeText={(t) => { setAddress(t); if (errors.address) setErrors((e) => ({ ...e, address: '' })); }}
              placeholder="House / Gat number, landmark, post office"
              error={errors.address}
            />
            <TextField
              label="Pincode"
              required
              icon="navigate-outline"
              value={pincode}
              onChangeText={(t) => { setPincode(t.replace(/[^0-9]/g, '').slice(0, 6)); if (errors.pincode) setErrors((e) => ({ ...e, pincode: '' })); }}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="6-digit pincode"
              error={errors.pincode}
              containerStyle={{ marginBottom: 0 }}
            />
          </Card>
        </>
      ) : null}

      <SectionTitle title="Login credentials" icon="lock-closed-outline" />
      <Card>
        <TextField
          label="Email"
          required
          icon="mail-outline"
          value={email}
          onChangeText={(t) => { setEmail(t); if (errors.email) setErrors((e) => ({ ...e, email: '' })); }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="you@example.com"
          error={errors.email}
          hint="You will sign in with this email and password."
        />
        <TextField
          label="Create password"
          required
          icon="lock-closed-outline"
          value={password}
          onChangeText={(t) => { setPassword(t); if (errors.password) setErrors((e) => ({ ...e, password: '' })); }}
          placeholder="Minimum 6 characters"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.password}
          hint="You can also sign in later with your mobile number + OTP."
          containerStyle={{ marginBottom: 0 }}
        />
      </Card>

      {role === 'farmer' ? (
        <>
          <SectionTitle title="Crops grown this season" icon="leaf-outline" />
          <Text style={[typography.small, { marginBottom: 10 }]}>Optional — helps your agronomist support you better.</Text>
          <View style={styles.chips}>
            {(crops.data ?? []).map((c) => (
              <Chip key={c.id} label={c.name} icon="leaf-outline" selected={cropIds.includes(c.id)} onPress={() => toggleCrop(c.id)} />
            ))}
          </View>
        </>
      ) : null}

      <Button
        title={phoneVerified ? 'Create account & continue' : 'Verify mobile number first'}
        icon="checkmark-circle-outline"
        size="lg"
        onPress={submit}
        loading={busy}
        disabled={!phoneVerified}
        style={{ marginTop: spacing.xl }}
      />
      <View style={styles.secureNote}>
        <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
        <Text style={[typography.small, { flex: 1 }]}>
          Your details are stored securely and used for orders, advisory support and account access.
        </Text>
      </View>
      <View style={styles.footerRow}>
        <Text style={typography.small}>Already have an account?</Text>
        <Pressable onPress={() => router.replace('/Login' as Href)} hitSlop={8} accessibilityRole="button">
          <Text style={styles.changeLink}>Sign in</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: spacing.sm, marginBottom: spacing.sm },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', ...shadowSoft },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  verifiedText: { fontSize: 12.5, fontWeight: '700', color: c.primaryDark },
  otpBox: { marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.bgAlt, borderWidth: 1, borderColor: c.border },
  changeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  changeLink: { color: c.primary, fontWeight: '800', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  secureNote: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 6, marginTop: 14, paddingHorizontal: 8 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.border },
}));
