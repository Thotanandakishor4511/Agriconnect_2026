import React from 'react';
import {Alert, Platform, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ROLE_LABELS,
  type ColorTokens
} from '@agriconnect/shared';
import {
  Avatar,
  Badge,
  Card,
  ListRow,
  Screen,
  SectionTitle,
  TopBar,
  colors,
  spacing,
  typography,
  useAuthStore,
  useProfile,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function ChannelPartnerMoreScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const signOut = useAuthStore((s) => s.signOut);

  const confirmSignOut = () => {
    const doSignOut = async () => {
      await signOut().catch(() => undefined);
      toast('Signed out', 'info');
      router.replace('/Login' as Href);
    };
    if (Platform.OS === 'web') {
      void doSignOut();
      return;
    }
    Alert.alert('Sign out?', 'You will need to sign in again to continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void doSignOut() },
    ]);
  };

  return (
    <Screen>
      <TopBar title="More" subtitle="Orders, commissions & field tools" profileId={profile.id} showCart={false} />
      <Card onPress={() => router.push('/Profile' as Href)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={profile.full_name} uri={profile.avatar_url} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={typography.h3}>{profile.full_name}</Text>
            <Text style={typography.small}>+91 {profile.phone} · {ROLE_LABELS[profile.role]}</Text>
          </View>
          <Badge label={profile.is_active ? 'Active' : 'Inactive'} tone={profile.is_active ? 'success' : 'danger'} size="sm" />
        </View>
      </Card>

      <SectionTitle title="Sell to a farmer" icon="storefront-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="people-outline" title="Create an order for a farmer" subtitle="Pick a farmer from Farmers → New order for this farmer, then add products to cart" onPress={() => router.push('/ChannelPartnerFarmers' as Href)} last />
      </Card>

      <SectionTitle title="Earnings & attendance" icon="cash-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="cash-outline" title="My commissions" subtitle="Pending, approved and received payouts" onPress={() => router.push('/Commissions' as Href)} />
        <ListRow icon="time-outline" tone="amber" title="Attendance" subtitle="Daily check-in & check-out" onPress={() => router.push('/Attendance' as Href)} />
        <ListRow icon="navigate-outline" tone="blue" title="Village visits" subtitle="Read-only timetable & visit reports across your villages" onPress={() => router.push('/Visits' as Href)} last />
      </Card>

      <SectionTitle title="Farmer support" icon="chatbubbles-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="help-buoy-outline" tone="amber" title="Farmer queries" subtitle="View, start and resolve questions from your villages" onPress={() => router.push('/Queries' as Href)} />
        <ListRow icon="chatbubbles-outline" tone="purple" title="Consultations" subtitle="Call & field-visit requests from your farmers" onPress={() => router.push('/Consultations' as Href)} />
        <ListRow icon="notifications-outline" tone="blue" title="Notifications" subtitle="Order, stock and payout updates" onPress={() => router.push('/Notifications' as Href)} last />
      </Card>

      <SectionTitle title="Account" icon="settings-outline" />
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
        <ListRow icon="person-circle-outline" title="My profile" onPress={() => router.push('/Profile' as Href)} last />
      </Card>

      <Text onPress={confirmSignOut} style={styles.signOut}>
        <Ionicons name="log-out-outline" size={16} color={colors.danger} /> Sign out
      </Text>
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  signOut: { textAlign: 'center', color: c.danger, fontWeight: '800', fontSize: 15, paddingVertical: 18 },
}));
