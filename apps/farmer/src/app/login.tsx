import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  APP_NAME,
  MOCK_OTP,
  ROLE_LABELS,
  TAGLINE,
  emailLoginSchema,
  normalizePhone,
  otpSchema,
  phoneSchema,
} from '@agriconnect/shared';
import { getApi, isDemoMode } from '@agriconnect/supabase';
import {
  Button,
  SegmentedTabs,
  TextField,
  colors,
  errorMessage,
  radius,
  spacing,
  typography,
  useAuthStore,
  useToast,
} from '@agriconnect/mobile-ui';

const DEMO_PHONE = '9830000001';
const DEMO_EMAIL = 'ramesh.farmer@agriconnect.demo';

export default function LoginScreen() {
  const router = useRouter();
  const toast = useToast();
  const hydrated = useAuthStore((s) => s.hydrated);
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);

  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState(isDemoMode ? DEMO_PHONE : '');
  const [otpPhone, setOtpPhone] = useState('');
  const [code, setCode] = useState('');
  const [identifier, setIdentifier] = useState(isDemoMode ? DEMO_EMAIL : '');
  const [password, setPassword] = useState(isDemoMode ? 'Demo@123' : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && profile?.role === 'farmer') router.replace('/(tabs)' as Href);
  }, [hydrated, profile, router]);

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
    setBanner(
      isDemoMode
        ? `Demo mode sends no SMS. Use OTP ${MOCK_OTP} to continue.`
        : `No SMS is sent in this demo. Use verification code ${MOCK_OTP} to continue.`,
    );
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
      const result = await getApi().auth.verifyPhoneOtp(otpPhone, parsed.data.code);
      if (result.needsRegistration || !result.profile) {
        router.push({ pathname: '/register', params: { phone: otpPhone } } as unknown as Href);
        return;
      }
      if (result.profile.role !== 'farmer') {
        await getApi().auth.signOut();
        setBanner(`This number belongs to a ${ROLE_LABELS[result.profile.role]}. Please use the ${ROLE_LABELS[result.profile.role]} app.`);
        return;
      }
      setProfile(result.profile);
      toast(`Welcome back, ${result.profile.full_name.split(' ')[0]}!`, 'success');
      router.replace('/(tabs)' as Href);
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
        setErrors({ password: parsed.error.issues[0]?.message ?? 'Enter your password' });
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
      const p = await getApi().auth.signInWithPassword(key, password);
      if (p.role !== 'farmer') {
        await getApi().auth.signOut();
        setBanner(`This account is a ${ROLE_LABELS[p.role]}. Please use the ${ROLE_LABELS[p.role]} app.`);
        return;
      }
      setProfile(p);
      toast(`Welcome back, ${p.full_name.split(' ')[0]}!`, 'success');
      router.replace('/(tabs)' as Href);
    } catch (e) {
      setErrors({ password: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.primaryDeep, colors.primary, '#2E9A62']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <SafeAreaView edges={['top']}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="leaf" size={26} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>{APP_NAME}</Text>
              <Text style={styles.brandTag}>{TAGLINE}</Text>
            </View>
          </View>
          <Text style={styles.heroTitle}>Your farm market,{'\n'}in your pocket.</Text>
          <Text style={styles.heroSub}>Order genuine inputs, follow your crop calendar and talk to your agronomist — all from one place.</Text>
        </SafeAreaView>
      </LinearGradient>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={typography.h2}>Farmer login</Text>
            <Text style={[typography.small, { marginTop: 3, marginBottom: 14 }]}>New here? Verify your mobile number and register in under a minute.</Text>
            <SegmentedTabs
              value={mode}
              onChange={(m) => {
                setMode(m);
                setErrors({});
                setBanner(null);
              }}
              tabs={[
                { value: 'otp', label: 'Mobile OTP' },
                { value: 'password', label: 'Password' },
              ]}
              style={{ marginBottom: 16 }}
            />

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
                  hint={isDemoMode ? `We'll send a 6-digit verification code (demo OTP: ${MOCK_OTP}).` : `A 6-digit verification code (demo OTP: ${MOCK_OTP}).`}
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
                  hint={
                    isDemoMode
                      ? `Use ${MOCK_OTP} for any demo number. An unknown number will continue to registration.`
                      : `Enter ${MOCK_OTP}. A new number will continue to registration.`
                  }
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
                  placeholder={isDemoMode ? 'e.g. ramesh.farmer@agriconnect.demo' : 'Mobile number or email'}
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
          </View>

          {isDemoMode ? (
            <View style={styles.pressCard}>
              <Text style={styles.pressTitle}>Press card · Demo credentials</Text>
              <Pressable onPress={() => { setMode('otp'); setStep('phone'); setPhone(DEMO_PHONE); }} style={styles.credRow}>
                <Ionicons name="phone-portrait-outline" size={16} color={colors.primary} />
                <Text style={styles.credText}>
                  OTP login: <Text style={styles.credStrong}>{DEMO_PHONE}</Text> · OTP <Text style={styles.credStrong}>{MOCK_OTP}</Text>
                </Text>
              </Pressable>
              <Pressable onPress={() => { setMode('password'); setIdentifier(DEMO_EMAIL); setPassword('Demo@123'); }} style={styles.credRow}>
                <Ionicons name="mail-outline" size={16} color={colors.primary} />
                <Text style={styles.credText}>
                  Password login: <Text style={styles.credStrong}>{DEMO_EMAIL}</Text> · <Text style={styles.credStrong}>Demo@123</Text>
                </Text>
              </Pressable>
              <Text style={[typography.small, { marginTop: 4 }]}>
                Other seeded farmers use 9830000002 … 9830000008. Try an unused number like 9876543210 to see registration.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  hero: { paddingHorizontal: spacing.xl, paddingBottom: 34, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  logo: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  brandTitle: { color: colors.white, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
  brandTag: { color: 'rgba(255,255,255,0.82)', fontSize: 12, marginTop: 1 },
  heroTitle: { color: colors.white, fontSize: 28, fontWeight: '800', marginTop: 22, lineHeight: 34, letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.86)', fontSize: 13.5, lineHeight: 20, marginTop: 8 },
  body: { padding: spacing.lg, paddingTop: -18, paddingBottom: 40 },
  card: { backgroundColor: colors.card, borderRadius: radius.xl, padding: spacing.xl, marginTop: -26, borderWidth: 1, borderColor: colors.border, shadowColor: '#0E261A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  banner: { flexDirection: 'row', gap: 8, backgroundColor: colors.infoLight, borderRadius: radius.md, padding: 10, marginBottom: 14 },
  otpHead: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: 12, marginBottom: 14 },
  pressCard: { marginTop: spacing.lg, backgroundColor: colors.bgAlt, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  pressTitle: { fontSize: 12, fontWeight: '800', color: colors.textSoft, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 8 },
  credRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
  credText: { flex: 1, fontSize: 12.5, color: colors.textSoft, lineHeight: 18 },
  credStrong: { fontWeight: '800', color: colors.text },
});
