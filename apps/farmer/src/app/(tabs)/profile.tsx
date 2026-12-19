import React from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ROLE_LABELS, formatDate, currentSeasonLabel } from '@agriconnect/shared';
import { isDemoMode } from '@agriconnect/supabase';
import {
  Avatar,
  Badge,
  Card,
  ListRow,
  Screen,
  SectionTitle,
  SkeletonList,
  TopBar,
  colors,
  spacing,
  typography,
  useAuthStore,
  useFarmerByProfile,
  useProfile,
  useToast,
} from '@agriconnect/mobile-ui';

export default function FarmerProfileTab() {
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const farmer = useFarmerByProfile(profile.id);
  const signOut = useAuthStore((s) => s.signOut);
  const f = farmer.data;

  const confirmSignOut = async () => {
    const doSignOut = async () => {
      await signOut();
      toast('Signed out', 'info');
      router.replace('/login' as Href);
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

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <Avatar name={profile.full_name} uri={profile.avatar_url} size={62} />
          <View style={{ flex: 1 }}>
            <Text style={typography.h2}>{profile.full_name}</Text>
            <Text style={typography.small}>
              +91 {profile.phone}
              {profile.email ? ` · ${profile.email}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <Badge label={ROLE_LABELS[profile.role]} tone="green" size="sm" icon="leaf" />
              <Badge label={profile.is_active ? 'Active' : 'Inactive'} tone={profile.is_active ? 'success' : 'danger'} size="sm" />
            </View>
          </View>
        </View>
      </Card>

      <SectionTitle title="Farm details" icon="home-outline" actionLabel="Edit" onAction={() => router.push('/edit-profile' as Href)} />
      {farmer.isLoading ? (
        <SkeletonList count={1} height={120} />
      ) : !f ? (
        <Card tone="warning">
          <Text style={typography.small}>Your farmer record is not linked yet. Contact your channel partner.</Text>
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          <Row label="Village" value={`${f.village?.name ?? '—'}${f.village ? `, ${f.village.taluka}, ${f.village.district}` : ''}`} />
          <Row label="Address" value={f.address || '—'} />
          <Row label="Pincode" value={f.pincode || '—'} />
          <Row label="Channel Partner" value={f.channel_partner ? `${f.channel_partner.full_name} · +91 ${f.channel_partner.phone}` : 'Not assigned'} />
          <Row label="Agronomist" value={f.agronomist ? `${f.agronomist.full_name} · +91 ${f.agronomist.phone}` : 'Not assigned'} />
          <Row label="Crops this season" value={f.crops.length ? f.crops.join(', ') : 'Not set'} />
          <Row label="Season" value={currentSeasonLabel()} />
          <Row label="Member since" value={formatDate(f.created_at)} />
        </Card>
      )}

      <SectionTitle title="Account" icon="settings-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="create-outline" title="Edit profile & farm details" onPress={() => router.push('/edit-profile' as Href)} />
        <ListRow icon="help-buoy-outline" tone="amber" title="My queries" subtitle="Questions you asked the experts" onPress={() => router.push('/queries' as Href)} />
        <ListRow icon="chatbubbles-outline" tone="blue" title="My consultations" subtitle="Calls & field visits" onPress={() => router.push('/consultations' as Href)} />
        <ListRow icon="notifications-outline" tone="purple" title="Notifications" onPress={() => router.push('/notifications' as Href)} last />
      </Card>

      <Card tone="flat" style={{ marginTop: spacing.lg }}>
        <Text style={typography.small}>
          <Text style={{ fontWeight: '800' }}>Data source: </Text>
          {isDemoMode ? 'Built-in demo mode (seeded data stored on this device)' : 'Supabase cloud project'}
        </Text>
      </Card>

      <View style={{ marginTop: spacing.lg }}>
        <Text
          onPress={() => void confirmSignOut()}
          style={styles.signOut}
        >
          <Ionicons name="log-out-outline" size={16} color={colors.danger} /> Sign out
        </Text>
      </View>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text style={typography.label}>{label}</Text>
      <Text style={{ fontSize: 14, color: colors.text, fontWeight: '600', marginTop: 2, lineHeight: 20 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  signOut: { textAlign: 'center', color: colors.danger, fontWeight: '800', fontSize: 15, paddingVertical: 14 },
});
