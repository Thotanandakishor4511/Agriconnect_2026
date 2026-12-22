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

export default function LoginScreen() {
  const router = useRouter();
  const toast = useToast();
  const hydrated = useAuthStore((s) => s.hydrated);
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);

  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [code, setCode] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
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
        router.push({ pathname: '/register', params: { phone: otpPhone } } as unknown as Href);
        return;
      }
      if (result.profile.role !== 'farmer') {
        await getApi().auth.signOutCurrentSession();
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
      const p = await getApi().auth.signInWithEmailOrPhoneAndPassword(key, password);
      if (p.role !== 'farmer') {
        await getApi().auth.signOutCurrentSession();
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
      <View style={styles.shell}>
        <LinearGradient colors={['#0B3F27', '#126A3F', '#1C9455']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View pointerEvents="none" style={styles.heroOrbOne} />
          <View pointerEvents="none" style={styles.heroOrbTwo} />
          <Ionicons name="leaf" size={190} color="rgba(255,255,255,0.055)" style={styles.heroWatermark} />
          <SafeAreaView edges={['top']}>
            <View style={styles.brandRow}>
              <View style={styles.logo}>
                <Ionicons name="leaf" size={25} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.brandTitle}>{APP_NAME}</Text>
                <Text style={styles.brandTag} numberOfLines={1}>{TAGLINE}</Text>
              </View>
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroTitle}>Your farm market,{'\n'}in your <Text style={styles.heroAccent}>pocket.</Text></Text>
              <Text style={styles.heroSub}>Order genuine inputs, follow your crop calendar and talk to your agronomist — all from one place.</Text>
              <View style={styles.heroPills}>
                <View style={styles.heroPill}>
                  <View style={styles.heroPillIcon}>
                    <Ionicons name="cash-outline" size={13} color={colors.white} />
                  </View>
                  <Text style={styles.heroPillText}>Cash on Delivery</Text>
                </View>
                <View style={styles.heroPill}>
                  <View style={styles.heroPillIcon}>
                    <Ionicons name="medkit-outline" size={13} color={colors.white} />
                  </View>
                  <Text style={styles.heroPillText}>Expert advice</Text>
                </View>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={typography.h2}>Farmer login</Text>
                  <Text style={[typography.small, { marginTop: 4 }]}>New here? Register with your number in under a minute.</Text>
                </View>
                <View style={styles.secureBadge}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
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
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EBF0E8', alignItems: 'center' },
  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.bg,
    shadowColor: '#0E261A',
    shadowOpacity: 0.12,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  hero: {
    paddingHorizontal: 22,
    paddingBottom: 50,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    zIndex: 0,
    shadowColor: colors.primaryDeep,
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 9 },
    elevation: 7,
  },
  heroOrbOne: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.07)', top: -110, right: -76 },
  heroOrbTwo: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.045)', bottom: -90, left: -62 },
  heroWatermark: { position: 'absolute', right: -34, bottom: -16, transform: [{ rotate: '-18deg' }] },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FDFCF8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#071A10',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  brandTitle: { color: colors.white, fontSize: 20.5, fontWeight: '800', letterSpacing: -0.35 },
  brandTag: { color: 'rgba(255,255,255,0.76)', fontSize: 11, marginTop: 2, letterSpacing: 0.05 },
  heroCopy: { marginTop: 27, maxWidth: 360 },
  heroTitle: { color: colors.white, fontSize: 30, fontWeight: '800', lineHeight: 36, letterSpacing: -0.85 },
  heroAccent: { color: '#FFD58B' },
  heroSub: { color: 'rgba(255,255,255,0.82)', fontSize: 13.5, lineHeight: 20.5, marginTop: 11 },
  heroPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 17 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingLeft: 7,
    paddingRight: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  heroPillIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPillText: { color: colors.white, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.05 },
  scroll: { zIndex: 2 },
  body: { paddingHorizontal: 18, paddingTop: 0, paddingBottom: 44 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    marginTop: -14,
    borderWidth: 1,
    borderColor: '#ECEEE7',
    shadowColor: '#0E261A',
    shadowOpacity: 0.13,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 11 },
    elevation: 8,
    zIndex: 2,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  secureBadge: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primaryMid, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.infoLight, borderRadius: radius.md, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#C9DDF2' },
  otpHead: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: 13, marginBottom: 14, borderWidth: 1, borderColor: colors.primaryMid },
});
