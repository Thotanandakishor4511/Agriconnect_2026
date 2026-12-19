import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_STATUS_TONES,
  CONSULTATION_TYPE_LABELS,
  currentSeasonLabel,
  formatCurrency,
  formatDate,
  type ConsultationRow,
  type VisitScheduleRow,
} from '@agriconnect/shared';
import {
  Badge,
  Card,
  ErrorState,
  ListRow,
  OrderCard,
  ScheduleCard,
  Screen,
  SectionTitle,
  SkeletonList,
  StatCard,
  StatGrid,
  TopBar,
  colors,
  radius,
  spacing,
  typography,
  useFarmerDashboard,
  useProfile,
  useRefresh,
} from '@agriconnect/mobile-ui';

export default function FarmerHome() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const dashboard = useFarmerDashboard(profile.id);
  const data = dashboard.data;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title={`Namaste, ${profile.full_name.split(' ')[0]}`} subtitle={data ? `${data.village?.name ?? 'Your village'} · ${currentSeasonLabel()}` : 'Welcome back'} profileId={profile.id} />

      {dashboard.isLoading ? (
        <SkeletonList count={4} />
      ) : dashboard.isError || !data ? (
        <ErrorState message={dashboard.error?.message} onRetry={() => void dashboard.refetch()} />
      ) : (
        <>
          <LinearGradient colors={[colors.primary, colors.primaryDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroBadge}>
              <Ionicons name="leaf" size={12} color={colors.primaryDeep} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primaryDeep, marginLeft: 4 }}>{currentSeasonLabel()} season</Text>
            </View>
            <Text style={styles.heroTitle}>Fresh inputs, better harvests.</Text>
            <Text style={styles.heroSub}>
              {data.farmer.crops.length ? `You grow ${data.farmer.crops.join(', ')}. ` : ''}
              Order from {data.farmer.village?.name ?? 'your village'} with cash on delivery.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <View style={styles.heroBtn}>
                <Ionicons name="storefront-outline" size={16} color={colors.primaryDeep} />
                <Text style={styles.heroBtnText} onPress={() => router.push('/(tabs)/market' as Href)}>
                  Browse market
                </Text>
              </View>
              <View style={[styles.heroBtn, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
                <Ionicons name="leaf-outline" size={16} color={colors.white} />
                <Text style={[styles.heroBtnText, { color: colors.white }]} onPress={() => router.push('/(tabs)/crops' as Href)}>
                  Crop calendar
                </Text>
              </View>
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard label="Active orders" value={data.pending_orders} icon="time-outline" tone="amber" onPress={() => router.push('/(tabs)/orders' as Href)} hint="Being prepared or on the way" />
            <StatCard label="Delivered orders" value={data.fulfilled_orders} icon="checkmark-done-outline" tone="green" onPress={() => router.push('/(tabs)/orders' as Href)} hint="Delivered to your farm" />
            <StatCard label="Total orders" value={data.total_orders} icon="receipt-outline" tone="blue" hint={`${formatCurrency(data.farmer.total_spent)} lifetime`} />
            <StatCard label="Open queries" value={data.open_queries} icon="help-buoy-outline" tone="purple" onPress={() => router.push('/queries' as Href)} hint="Questions for experts" />
          </StatGrid>

          {data.next_visit ? (
            <>
              <SectionTitle title="Next agronomist visit" icon="navigate-outline" />
              <ScheduleCard schedule={data.next_visit as VisitScheduleRow} />
            </>
          ) : null}

          {data.upcoming_consultation ? <ConsultationCard consultation={data.upcoming_consultation} /> : null}

          <SectionTitle title="Recent orders" actionLabel="View all" onAction={() => router.push('/(tabs)/orders' as Href)} />
          {data.recent_orders.length === 0 ? (
            <Card tone="flat">
              <Text style={[typography.body, { color: colors.textSoft }]}>You haven’t placed an order yet. Explore the marketplace for seeds, fertilisers and crop protection.</Text>
            </Card>
          ) : (
            data.recent_orders.map((o) => <OrderCard key={o.id} order={o} onPress={() => router.push(`/order/${o.id}` as Href)} />)
          )}

          <SectionTitle title="Your support team" icon="people-outline" />
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {data.channel_partner ? (
              <ListRow
                icon="people-outline"
                title={data.channel_partner.full_name}
                subtitle={`Channel Partner · ${data.farmer.village?.name ?? ''}`}
                right={
                  <View style={styles.callBtn}>
                    <Ionicons name="call" size={16} color={colors.primary} onPress={() => void Linking.openURL(`tel:+91${data.channel_partner?.phone}`)} />
                  </View>
                }
                onPress={() => void Linking.openURL(`tel:+91${data.channel_partner?.phone}`)}
                showChevron={false}
              />
            ) : null}
            {data.farmer.agronomist ? (
              <ListRow
                icon="medkit-outline"
                tone="purple"
                title={data.farmer.agronomist.full_name}
                subtitle="Agronomist · crop advisory & field visits"
                right={
                  <View style={[styles.callBtn, { backgroundColor: colors.purpleLight }]}>
                    <Ionicons name="call" size={16} color={colors.purple} />
                  </View>
                }
                onPress={() => void Linking.openURL(`tel:+91${data.farmer.agronomist?.phone}`)}
                showChevron={false}
                last
              />
            ) : null}
            {!data.channel_partner && !data.farmer.agronomist ? <Text style={[typography.small, { paddingVertical: 14 }]}>Your village support team will be assigned soon.</Text> : null}
          </Card>

          <SectionTitle title="Quick actions" icon="flash-outline" />
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            <ListRow icon="leaf-outline" title="Crop calendar" subtitle="Stage-wise problems & solutions" onPress={() => router.push('/(tabs)/crops' as Href)} />
            <ListRow icon="help-buoy-outline" tone="amber" title="Ask a question" subtitle="Get answers from agronomists" onPress={() => router.push('/queries' as Href)} />
            <ListRow icon="chatbubbles-outline" tone="blue" title="Book a consultation" subtitle="Expert call or field visit" onPress={() => router.push('/consultations' as Href)} />
            <ListRow icon="notifications-outline" tone="purple" title="Notifications" subtitle={`${data.unread_notifications} unread update${data.unread_notifications === 1 ? '' : 's'}`} onPress={() => router.push('/notifications' as Href)} last />
          </Card>
        </>
      )}
    </Screen>
  );
}

function ConsultationCard({ consultation }: { consultation: ConsultationRow }) {
  return (
    <Card style={{ marginTop: spacing.lg }} tone="info">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={typography.h3}>Upcoming consultation</Text>
        <Badge label={CONSULTATION_STATUS_LABELS[consultation.status]} tone={CONSULTATION_STATUS_TONES[consultation.status]} size="sm" />
      </View>
      <Text style={[typography.body, { marginTop: 6, color: colors.textSoft }]}>
        {CONSULTATION_TYPE_LABELS[consultation.type]} on {formatDate(consultation.preferred_date)}
      </Text>
      {consultation.assigned_agronomist_name ? <Text style={[typography.small, { marginTop: 2 }]}>With {consultation.assigned_agronomist_name}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg, shadowColor: '#0E261A', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accentLight, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  heroTitle: { color: colors.white, fontSize: 22, fontWeight: '800', marginTop: 10, letterSpacing: -0.3 },
  heroSub: { color: 'rgba(255,255,255,0.86)', fontSize: 13.5, lineHeight: 19, marginTop: 5 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.full, gap: 5 },
  heroBtnText: { color: colors.primaryDeep, fontSize: 12.5, fontWeight: '800' },
  callBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
});
