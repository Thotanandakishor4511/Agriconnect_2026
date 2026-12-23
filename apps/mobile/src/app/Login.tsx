import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  APP_NAME,
  MOCK_OTP,
  dashboardRouteForRole,
  emailLoginSchema,
  isMobileRole,
  normalizePhone,
  otpSchema,
  phoneSchema,
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Button,
  SegmentedTabs,
  TextField,
  colors,
  errorMessage,
  radius,
  typography,
  useAuthStore,
  useToast,
} from '@agriconnect/mobile-ui';

const ADMIN_PORTAL_MESSAGE =
  'Branch Admin accounts use the AgriConnect Admin web portal, not the mobile app. Sign in with a Farmer, Agronomist or Channel Partner account.';

/** Small tree + sun mark used in the brand tile (variant 1: no hero watermark). */
function TreeSunMark() {
  return (
    <View style={styles.logo}>
      <View style={styles.logoSun} />
      <View style={styles.logoTrunk} />
      <View style={styles.logoCanopy} />
      <View style={styles.logoCanopyShade} />
    </View>
  );
}

export default function LoginScreen() {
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
          <View style={styles.brandRow}>
            <TreeSunMark />
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>{APP_NAME}</Text>
              <Text style={styles.brandTag} numberOfLines={1}>Farm smarter, together.</Text>
            </View>
          </View>
          <View style={styles.welcomeCopy}>
            <Text style={styles.welcomeTitle}>Welcome back.</Text>
            <Text style={styles.welcomeSub}>Sign in to continue to your dashboard.</Text>
          </View>
        </SafeAreaView>

        <View style={styles.surface}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Sign in to AgriConnect</Text>
                    <Text style={[typography.small, { marginTop: 4 }]}>Use mobile OTP or email &amp; password.</Text>
                  </View>
                  <View style={styles.secureBadge}>
                    <Ionicons name="shield-checkmark-outline" size={19} color={colors.danger} />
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
                style={{ marginBottom: 18 }}
              />

              {signedInAdmin ? (
                <View style={styles.adminBanner}>
                  <Ionicons name="desktop-outline" size={18} color={colors.info} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.adminBannerTitle}>Admin account signed in</Text>
                    <Text style={styles.adminBannerText}>
                      Branch Admin accounts use the AgriConnect Admin web portal. Sign out to use a mobile role account.
                    </Text>
                    <Button
                      title="Sign out admin account"
                      icon="log-out-outline"
                      variant="secondary"
                      size="sm"
                      loading={adminSigningOut}
                      onPress={signOutAdmin}
                      style={{ marginTop: 10, alignSelf: 'flex-start' }}
                    />
                  </View>
                </View>
              ) : null}

              {banner ? (
                <View style={styles.banner}>
                  <Ionicons name="information-circle" size={17} color={colors.info} />
                  <Text style={{ flex: 1, fontSize: 12.5, color: colors.info, lineHeight: 17 }}>{banner}</Text>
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
                    hint={`A 6-digit verification code is required (verification code: ${MOCK_OTP}).`}
                  />
                  <Button title="Send OTP" icon="chatbubble-ellipses-outline" onPress={sendOtp} />
                </>
              ) : null}

              {mode === 'otp' && step === 'otp' ? (
                <>
                  <View style={styles.otpHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={typography.small}>OTP sent to</Text>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>+91 {otpPhone}</Text>
                    </View>
                    <Pressable onPress={() => { setStep('phone'); setErrors({}); setBanner(null); }} hitSlop={8}>
                      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Change number</Text>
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
                    inputStyle={{ letterSpacing: 6, fontSize: 18, fontWeight: '800' }}
                  />
                  <Button title="Verify & continue" icon="checkmark-circle-outline" onPress={verifyOtp} loading={busy} />
                  <Pressable onPress={() => setCode(MOCK_OTP)} style={{ marginTop: 10, alignSelf: 'center' }}>
                    <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Fill OTP ({MOCK_OTP})</Text>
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
                </>
              ) : null}

              <View style={styles.footerRow}>
                <Text style={typography.small}>New to AgriConnect?</Text>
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#E9ECE4', alignItems: 'center' },
  shell: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: colors.bgAlt },
  header: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 22 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#E5F0DC',
    overflow: 'hidden',
  },
  logoSun: { position: 'absolute', top: 7, right: 6, width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent },
  logoTrunk: { position: 'absolute', bottom: 6, left: 18, width: 3, height: 10, borderRadius: 2, backgroundColor: '#8A6740' },
  logoCanopy: { position: 'absolute', bottom: 12, left: 9, width: 21, height: 21, borderRadius: 11, backgroundColor: '#2E7D4F' },
  logoCanopyShade: { position: 'absolute', bottom: 15, left: 9, width: 12, height: 12, borderRadius: 6, backgroundColor: '#58A46B' },
  brandTitle: { color: '#1E3B29', fontSize: 19, fontWeight: '800', letterSpacing: -0.35 },
  brandTag: { color: '#7A8780', fontSize: 11, marginTop: 1 },
  welcomeCopy: { marginTop: 30 },
  welcomeTitle: { color: '#1E3B29', fontSize: 28, fontWeight: '800', letterSpacing: -0.7 },
  welcomeSub: { color: '#6F7B73', fontSize: 13, lineHeight: 19, marginTop: 6 },
  surface: {
    flex: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: '#EAECE5',
    borderBottomWidth: 0,
    shadowColor: '#0E261A',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
    elevation: 4,
  },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 22, flexGrow: 1 },
  card: { flex: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.25 },
  secureBadge: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.dangerLight, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.infoLight, borderRadius: radius.md, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#C9DDF2' },
  adminBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.infoLight, borderRadius: radius.md, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#C9DDF2' },
  adminBannerTitle: { fontSize: 13.5, fontWeight: '800', color: colors.info },
  adminBannerText: { fontSize: 12.5, color: colors.info, lineHeight: 17, marginTop: 2 },
  otpHead: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: 13, marginBottom: 14, borderWidth: 1, borderColor: colors.primaryMid },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 'auto', paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border },
  link: { color: colors.primary, fontWeight: '800', fontSize: 13 },
});
