import React, { useEffect, useState } from 'react';
import {KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  MOCK_OTP,
  dashboardRouteForRole,
  emailLoginSchema,
  isMobileRole,
  normalizePhone,
  otpSchema,
  phoneSchema,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  BrandRow,
  Button,
  SegmentedTabs,
  TextField,
  brand,
  colors,
  errorMessage,
  radius,
  typography,
  useAuthStore,
  useSafeAreaInsets,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

const ADMIN_PORTAL_MESSAGE =
  'Branch Admin accounts use the Agri Connect Admin web portal, not the mobile app. Sign in with a Farmer, Agronomist or Channel Partner account.';

export default function LoginScreen() {
  const styles = useThemeStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const hydrated = useAuthStore((s) => s.hydrated);
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);
  const signOut = useAuthStore((s) => s.signOut);

  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [code, setCode] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [adminSigningOut, setAdminSigningOut] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const signedInAdmin = hydrated && !!profile && !isMobileRole(profile.role);

  useEffect(() => {
    if (!hydrated || !profile) return;
    if (isMobileRole(profile.role)) {
      const route = dashboardRouteForRole(profile.role);
      if (route) router.replace(route as Href);
    }
  }, [hydrated, profile, router]);

  const goToDashboard = (role: Parameters<typeof dashboardRouteForRole>[0]) => {
    const route = dashboardRouteForRole(role);
    if (route) router.replace(route as Href);
  };

  const sendOtp = () => {
    const parsed = phoneSchema.safeParse({ phone });
    if (!parsed.success) {
      setErrors({ phone: parsed.error.issues[0]?.message ?? 'Enter a valid mobile number' });
      return;
    }
    setErrors({});
    setOtpPhone(normalizePhone(phone));
    setCode('');
    setStep('otp');
    setBanner(`Use verification code ${MOCK_OTP} to continue.`);
  };

  const verifyOtp = async () => {
    const parsed = otpSchema.safeParse({ code });
    if (!parsed.success) {
      setErrors({ code: parsed.error.issues[0]?.message ?? 'Enter the 6-digit OTP' });
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const result = await getApi().auth.verifyPhoneOtpCode(otpPhone, parsed.data.code);
      if (result.needsRegistration || !result.profile) {
        router.push({ pathname: '/Register', params: { phone: otpPhone } } as unknown as Href);
        return;
      }
      if (!isMobileRole(result.profile.role)) {
        await getApi().auth.signOutCurrentSession();
        setProfile(null);
        setBanner(ADMIN_PORTAL_MESSAGE);
        return;
      }
      setProfile(result.profile);
      toast(`Welcome back, ${result.profile.full_name.split(' ')[0]}!`, 'success');
      goToDashboard(result.profile.role);
    } catch (e) {
      setErrors({ code: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const signInPassword = async () => {
    const key = identifier.trim();
    if (!key) {
      setErrors({ identifier: 'Enter your mobile number or email' });
      return;
    }
    if (key.includes('@')) {
      const parsed = emailLoginSchema.safeParse({ email: key, password });
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        if (first?.path[0] === 'email') {
          setErrors({ identifier: first.message });
        } else {
          setErrors({ password: first?.message ?? 'Enter your password' });
        }
        return;
      }
    } else if (!/^[6-9]\d{9}$/.test(normalizePhone(key))) {
      setErrors({ identifier: 'Enter a valid 10-digit mobile number or email' });
      return;
    }
    if (password.length < 6) {
      setErrors({ password: 'Password must be at least 6 characters' });
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const p = await getApi().auth.signInWithEmailOrPhoneAndPassword(key, password);
      if (!isMobileRole(p.role)) {
        await getApi().auth.signOutCurrentSession();
        setProfile(null);
        setBanner(ADMIN_PORTAL_MESSAGE);
        return;
      }
      setProfile(p);
      toast(`Welcome back, ${p.full_name.split(' ')[0]}!`, 'success');
      goToDashboard(p.role);
    } catch (e) {
      setErrors({ password: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const signOutAdmin = async () => {
    setAdminSigningOut(true);
    try {
      await signOut();
      setBanner(null);
      setErrors({});
    } finally {
      setAdminSigningOut(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.shell}>
        <SafeAreaView edges={['top']} style={styles.header}>
          <BrandRow size={44} />
          <View style={styles.welcomeCopy}>
            <Text style={styles.welcomeTitle}>Welcome back.</Text>
            <Text style={styles.welcomeSub}>Sign in to continue to your dashboard.</Text>
          </View>
        </SafeAreaView>

        <View style={styles.surface}>
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView
              style={styles.flex}
              contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>Sign in to {brand.name}</Text>
                    <Text style={styles.cardSub}>Use mobile OTP or email &amp; password.</Text>
                  </View>
                  <View style={styles.secureBadge}>
                    <Ionicons name="shield-checkmark-outline" size={19} color={colors.shieldFg} />
                  </View>
                </View>

                <SegmentedTabs
                  value={mode}
                  fill
                  onChange={(m) => {
                    setMode(m);
                    setErrors({});
                    setBanner(null);
                  }}
                  tabs={[
                    { value: 'otp', label: 'Mobile OTP' },
                    { value: 'password', label: 'Password' },
                  ]}
                  style={styles.tabs}
                />

                {signedInAdmin ? (
                  <View style={styles.adminBanner}>
                    <Ionicons name="desktop-outline" size={18} color={colors.info} style={styles.bannerIcon} />
                    <View style={styles.flex}>
                      <Text style={styles.adminBannerTitle}>Admin account signed in</Text>
                      <Text style={styles.adminBannerText}>
                        Branch Admin accounts use the Agri Connect Admin web portal. Sign out to use a mobile role account.
                      </Text>
                      <Button
                        title="Sign out admin account"
                        icon="log-out-outline"
                        variant="secondary"
                        size="sm"
                        loading={adminSigningOut}
                        onPress={signOutAdmin}
                        style={styles.bannerButton}
                      />
                    </View>
                  </View>
                ) : null}

                {banner ? (
                  <View style={styles.banner}>
                    <Ionicons name="information-circle" size={17} color={colors.info} />
                    <Text style={styles.bannerText}>{banner}</Text>
                  </View>
                ) : null}

                {mode === 'otp' && step === 'phone' ? (
                  <>
                    <TextField
                      label="Mobile number"
                      required
                      icon="call-outline"
                      value={phone}
                      onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number"
                      keyboardType="number-pad"
                      maxLength={10}
                      error={errors.phone}
                    />
                    <View style={styles.demoNote}>
                      <Ionicons name="information-circle-outline" size={15} color={colors.primary} />
                      <Text style={styles.demoNoteText}>Demo verification code: {MOCK_OTP}</Text>
                    </View>
                    <Button title="Send OTP" icon="chatbubble-ellipses-outline" onPress={sendOtp} />
                    <TrustRow />
                  </>
                ) : null}

                {mode === 'otp' && step === 'otp' ? (
                  <>
                    <View style={styles.otpHead}>
                      <View style={styles.flex}>
                        <Text style={styles.otpHeadLabel}>OTP sent to</Text>
                        <Text style={styles.otpHeadPhone}>+91 {otpPhone}</Text>
                      </View>
                      <Pressable
                        onPress={() => { setStep('phone'); setErrors({}); setBanner(null); }}
                        hitSlop={8}
                        accessibilityRole="button"
                      >
                        <Text style={styles.link}>Change number</Text>
                      </Pressable>
                    </View>
                    <TextField
                      label="Enter OTP"
                      required
                      icon="key-outline"
                      value={code}
                      onChangeText={(t) => setCode(t.replace(/[^0-9]/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      keyboardType="number-pad"
                      maxLength={6}
                      error={errors.code}
                      hint={`Enter ${MOCK_OTP}. A new number will continue to registration.`}
                      inputStyle={styles.otpInput}
                    />
                    <Button title="Verify & continue" icon="checkmark-circle-outline" onPress={verifyOtp} loading={busy} />
                    <Pressable onPress={() => setCode(MOCK_OTP)} style={styles.fillOtp} accessibilityRole="button">
                      <Text style={styles.link}>Fill OTP ({MOCK_OTP})</Text>
                    </Pressable>
                  </>
                ) : null}

                {mode === 'password' ? (
                  <>
                    <TextField
                      label="Mobile number or email"
                      required
                      icon="person-outline"
                      value={identifier}
                      onChangeText={setIdentifier}
                      placeholder="Mobile number or email"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      error={errors.identifier}
                    />
                    <TextField
                      label="Password"
                      required
                      icon="lock-closed-outline"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Your password"
                      secureTextEntry
                      error={errors.password}
                    />
                    <Button title="Sign in" icon="log-in-outline" onPress={signInPassword} loading={busy} />
                    <TrustRow />
                  </>
                ) : null}

                <View style={styles.footerRow}>
                  <Text style={typography.small}>New to {brand.name}?</Text>
                  <Pressable onPress={() => router.push('/Register' as Href)} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.link}>Create an account</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </View>
    </View>
  );
}

/** Subtle trust line below the primary action (premium, calm reassurance). */
function TrustRow() {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.trustRow}>
      <Ionicons name="shield-checkmark" size={14} color={colors.primary} />
      <Text style={styles.trustText}>Cash on Delivery · Verified village network</Text>
    </View>
  );
}

const makeStyles = defineStyles((c) => ({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: c.canvas, alignItems: 'center' },
  shell: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: c.cream },
  header: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 26 },
  welcomeCopy: { marginTop: 32 },
  welcomeTitle: { color: c.deepGreen, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  welcomeSub: { color: c.muted, fontSize: 13.5, lineHeight: 20, marginTop: 7 },
  surface: {
    flex: 1,
    backgroundColor: c.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: c.cardBorder,
    borderBottomWidth: 0,
    shadowColor: c.primaryDeep,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
    elevation: 4,
  },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 22, paddingTop: 26, paddingBottom: 22, flexGrow: 1 },
  card: { flex: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  cardTitle: { color: c.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  cardSub: { color: c.muted, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  secureBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: c.shieldBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { marginBottom: 20 },
  demoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: c.primaryLight,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: -4,
    marginBottom: 14,
  },
  demoNoteText: { fontSize: 12.5, fontWeight: '600', color: c.primaryDark },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
  },
  trustText: { fontSize: 11.5, fontWeight: '600', color: c.muted },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: c.infoLight,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: c.infoBorder,
  },
  bannerIcon: { marginTop: 1 },
  bannerText: { flex: 1, fontSize: 12.5, color: c.info, lineHeight: 17 },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: c.infoLight,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: c.infoBorder,
  },
  adminBannerTitle: { fontSize: 13.5, fontWeight: '800', color: c.info },
  adminBannerText: { fontSize: 12.5, color: c.info, lineHeight: 17, marginTop: 2 },
  bannerButton: { marginTop: 10, alignSelf: 'flex-start' },
  otpHead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.primaryLight,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.primaryMid,
  },
  otpHeadLabel: { fontSize: 11.5, color: c.muted, fontWeight: '700' },
  otpHeadPhone: { fontSize: 16, fontWeight: '800', color: c.text, marginTop: 2 },
  otpInput: { letterSpacing: 6, fontSize: 18, fontWeight: '800' },
  fillOtp: { marginTop: 12, alignSelf: 'center', paddingVertical: 4 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 'auto',
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  link: { color: c.primary, fontWeight: '800', fontSize: 13 },
}));
