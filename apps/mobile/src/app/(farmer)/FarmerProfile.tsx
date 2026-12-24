import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ROLE_LABELS,
  formatDate,
  currentSeasonLabel,
  type ColorTokens
} from '@agriconnect/shared';
import {
  AppearanceSection,
  Avatar,
  Card,
  ListRow,
  Screen,
  SectionTitle,
  SkeletonList,
  TopBar,
  colors,
  radius,
  spacing,
  typography,
  useAuthStore,
  useFarmerByProfile,
  useProfile,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function FarmerProfileScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const farmer = useFarmerByProfile(profile.id);
  const signOut = useAuthStore((s) => s.signOut);
  const f = farmer.data;

  const confirmSignOut = async () => {
    const doSignOut = async () => {
      await signOut().catch(() => undefined);
      toast('Signed out', 'info');
      router.replace('/Login' as Href);
    };
    if (Platform.OS === 'web') {
      await doSignOut();
      return;
    }
    Alert.alert('Sign out?', 'You will need to log in again to place orders.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void doSignOut() },
    ]);
  };

  return (
    <Screen>
      <TopBar title="My profile" subtitle="Farmer account" profileId={profile.id} showCart={false} />

      <LinearGradient colors={[colors.heroStart, colors.heroMid, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.profileHero}>
        <View pointerEvents="none" style={styles.heroOrb} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={styles.avatarRing}>
            <Avatar name={profile.full_name} uri={profile.avatar_url} size={66} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileHeroName}>{profile.full_name}</Text>
            <Text style={styles.profileHeroMeta} numberOfLines={2}>
              +91 {profile.phone}
              {profile.email ? ` · ${profile.email}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <View style={styles.heroPill}>
                <Ionicons name="leaf" size={11} color={colors.white} />
                <Text style={styles.heroPillText}>{ROLE_LABELS[profile.role]}</Text>
              </View>
              <View style={[styles.heroPill, { backgroundColor: profile.is_active ? 'rgba(255,255,255,0.92)' : 'rgba(255,210,200,0.95)' }]}>
                <View style={[styles.statusDot, { backgroundColor: profile.is_active ? colors.primary : colors.danger }]} />
                <Text style={[styles.heroPillText, { color: profile.is_active ? colors.primaryDark : colors.danger }]}>
                  {profile.is_active ? 'Active' : 'Inactive'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </LinearGradient>

      <SectionTitle title="Farm details" icon="home-outline" actionLabel="Edit" onAction={() => router.push('/EditProfile' as Href)} />
      {farmer.isLoading ? (
        <SkeletonList count={1} height={120} />
      ) : !f ? (
        <Card tone="warning">
          <Text style={typography.small}>Your farmer record is not linked yet. Contact your Channel Partner.</Text>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 6 }}>
          <ProfileDetailRow label="Village" value={`${f.village?.name ?? '—'}${f.village ? `, ${f.village.taluka}, ${f.village.district}` : ''}`} />
          <ProfileDetailRow label="Address" value={f.address || '—'} />
          <ProfileDetailRow label="Pincode" value={f.pincode || '—'} />
          <ProfileDetailRow label="Channel Partner" value={f.channel_partner ? `${f.channel_partner.full_name} · +91 ${f.channel_partner.phone}` : 'Not assigned'} />
          <ProfileDetailRow label="Agronomist" value={f.agronomist ? `${f.agronomist.full_name} · +91 ${f.agronomist.phone}` : 'Not assigned'} />
          <ProfileDetailRow label="Crops this season" value={f.crops.length ? f.crops.join(', ') : 'Not set'} />
          <ProfileDetailRow label="Season" value={currentSeasonLabel()} />
          <ProfileDetailRow label="Member since" value={formatDate(f.created_at)} last />
        </Card>
      )}

      <AppearanceSection />

      <SectionTitle title="Account" icon="settings-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="create-outline" title="Edit profile & farm details" onPress={() => router.push('/EditProfile' as Href)} />
        <ListRow icon="help-buoy-outline" tone="amber" title="My queries" subtitle="Questions you asked the experts" onPress={() => router.push('/Queries' as Href)} />
        <ListRow icon="chatbubbles-outline" tone="blue" title="My consultations" subtitle="Calls & field visits" onPress={() => router.push('/Consultations' as Href)} />
        <ListRow icon="notifications-outline" tone="purple" title="Notifications" onPress={() => router.push('/Notifications' as Href)} last />
      </Card>

      <View style={styles.dataSource}>
        <Ionicons name="cloud-done-outline" size={16} color={colors.muted} />
        <Text style={typography.small}>
          <Text style={{ fontWeight: '800', color: colors.textSoft }}>Data source: </Text>
          Supabase cloud project
        </Text>
      </View>

      <Pressable onPress={() => void confirmSignOut()} style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.85 }]}>
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

function ProfileDetailRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={[styles.detailRow, !last && styles.detailRowBorder]}>
      <Text style={typography.label}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const makeStyles = defineStyles((c) => ({
  profileHero: {
    borderRadius: radius.xl,
    padding: 18,
    overflow: 'hidden',
    shadowColor: c.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 7,
  },
  heroOrb: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.07)', top: -78, right: -48 },
  avatarRing: { padding: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.26)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  profileHeroName: { color: c.white, fontSize: 21, fontWeight: '800', letterSpacing: -0.35 },
  profileHeroMeta: { color: 'rgba(255,255,255,0.84)', fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 9, paddingVertical: 4.5, borderRadius: 999 },
  heroPillText: { color: c.white, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.15 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  detailRow: { paddingVertical: 10 },
  detailRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  detailValue: { fontSize: 14.5, color: c.text, fontWeight: '600', marginTop: 3, lineHeight: 20 },
  dataSource: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: spacing.lg, paddingVertical: 4 },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    marginTop: spacing.md,
    borderRadius: radius.md,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.dangerBorderStrong,
  },
  signOutText: { color: c.danger, fontWeight: '800', fontSize: 15 },
}));
