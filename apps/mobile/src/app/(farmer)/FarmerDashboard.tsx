import React from 'react';
import {Linking, Pressable, Text, View} from 'react-native';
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
  type ColorTokens
} from '@agriconnect/shared';
import {
  Badge,
  Button,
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
  type IconName,
  useFarmerDashboard,
  useProfile,
  useRefresh,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function FarmerDashboard() {
  const styles = useThemeStyles(makeStyles);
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
          <LinearGradient colors={[colors.heroStart, colors.heroMid, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View pointerEvents="none" style={styles.heroOrbOne} />
            <View pointerEvents="none" style={styles.heroOrbTwo} />
            <View style={styles.heroBadge}>
              <Ionicons name="leaf" size={12} color={colors.heroBadgeFg} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.heroBadgeFg, marginLeft: 4 }}>{currentSeasonLabel()} season</Text>
            </View>
            <Text style={styles.heroTitle}>Fresh inputs, better harvests.</Text>
            <Text style={styles.heroSub}>
              {data.farmer.crops.length ? `You grow ${data.farmer.crops.join(', ')}. ` : ''}
              Order from {data.farmer.village?.name ?? 'your village'} with cash on delivery.
            </Text>
            <View style={styles.heroActions}>
              <Pressable onPress={() => router.push('/FarmerMarket' as Href)} style={({ pressed }) => [styles.heroBtn, pressed && { opacity: 0.88 }]}>
                <Ionicons name="storefront-outline" size={16} color={colors.primaryDeep} />
                <Text style={styles.heroBtnText}>Browse market</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/FarmerCrops' as Href)} style={({ pressed }) => [styles.heroBtn, styles.heroBtnGlass, pressed && { opacity: 0.88 }]}>
                <Ionicons name="leaf-outline" size={16} color={colors.white} />
                <Text style={[styles.heroBtnText, { color: colors.white }]}>Crop calendar</Text>
              </Pressable>
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard label="Active orders" value={data.pending_orders} icon="time-outline" tone="amber" onPress={() => router.push('/FarmerOrders' as Href)} hint="Being prepared or on the way" />
            <StatCard label="Delivered orders" value={data.fulfilled_orders} icon="checkmark-done-outline" tone="green" onPress={() => router.push('/FarmerOrders' as Href)} hint="Delivered to your farm" />
            <StatCard label="Total orders" value={data.total_orders} icon="receipt-outline" tone="blue" hint={`${formatCurrency(data.farmer.total_spent)} lifetime`} />
            <StatCard label="Open queries" value={data.open_queries} icon="help-buoy-outline" tone="purple" onPress={() => router.push('/Queries' as Href)} hint="Questions for experts" />
          </StatGrid>

          {data.next_visit ? (
            <>
              <SectionTitle title="Next agronomist visit" icon="navigate-outline" />
              <ScheduleCard schedule={data.next_visit as VisitScheduleRow} />
            </>
          ) : null}

          {data.upcoming_consultation ? <ConsultationCard consultation={data.upcoming_consultation} /> : null}

          <SectionTitle title="Recent orders" actionLabel="View all" onAction={() => router.push('/FarmerOrders' as Href)} />
          {data.recent_orders.length === 0 ? (
            <Card style={styles.emptyOrders}>
              <View style={styles.emptyOrdersIcon}>
                <Ionicons name="basket-outline" size={22} color={colors.primary} />
              </View>
              <Text style={styles.emptyOrdersTitle}>No orders yet</Text>
              <Text style={[typography.small, { textAlign: 'center', marginTop: 4 }]}>
                Explore the marketplace for seeds, fertilisers and crop protection.
              </Text>
              <Button title="Explore marketplace" icon="storefront-outline" variant="secondary" size="sm" fullWidth={false} onPress={() => router.push('/FarmerMarket' as Href)} style={{ marginTop: 12, alignSelf: 'center' }} />
            </Card>
          ) : (
            data.recent_orders.map((o) => <OrderCard key={o.id} order={o} onPress={() => router.push(`/OrderDetails?id=${o.id}` as Href)} />)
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
          <View style={styles.quickGrid}>
            <QuickAction icon="leaf-outline" tone="green" title="Crop calendar" subtitle="Stage-wise problems & solutions" onPress={() => router.push('/FarmerCrops' as Href)} />
            <QuickAction icon="help-buoy-outline" tone="amber" title="Ask a question" subtitle="Get answers from agronomists" onPress={() => router.push('/Queries' as Href)} />
            <QuickAction icon="chatbubbles-outline" tone="blue" title="Book a consultation" subtitle="Expert call or field visit" onPress={() => router.push('/Consultations' as Href)} />
            <QuickAction icon="notifications-outline" tone="purple" title="Notifications" subtitle={`${data.unread_notifications} unread update${data.unread_notifications === 1 ? '' : 's'}`} onPress={() => router.push('/Notifications' as Href)} />
          </View>
        </>
      )}
    </Screen>
  );
}

function ConsultationCard({ consultation }: { consultation: ConsultationRow }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Card style={{ marginTop: spacing.lg }} tone="info">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <View style={styles.consultIcon}>
            <Ionicons name="chatbubbles-outline" size={16} color={colors.info} />
          </View>
          <Text style={typography.h3}>Upcoming consultation</Text>
        </View>
        <Badge label={CONSULTATION_STATUS_LABELS[consultation.status]} tone={CONSULTATION_STATUS_TONES[consultation.status]} size="sm" />
      </View>
      <Text style={[typography.body, { marginTop: 8, color: colors.textSoft }]}>
        {CONSULTATION_TYPE_LABELS[consultation.type]} on {formatDate(consultation.preferred_date)}
      </Text>
      {consultation.assigned_agronomist_name ? <Text style={[typography.small, { marginTop: 3 }]}>With {consultation.assigned_agronomist_name}</Text> : null}
    </Card>
  );
}

function QuickAction({
  icon,
  tone,
  title,
  subtitle,
  onPress,
}: {
  icon: IconName;
  tone: 'green' | 'amber' | 'blue' | 'purple';
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const styles = useThemeStyles(makeStyles);
  const palette = {
    green: { bg: colors.primaryLight, fg: colors.primary },
    amber: { bg: colors.accentLight, fg: colors.warning },
    blue: { bg: colors.infoLight, fg: colors.info },
    purple: { bg: colors.purpleLight, fg: colors.purple },
  }[tone];
  return (
    <Card onPress={onPress} style={styles.quickCard}>
      <View style={styles.quickTop}>
        <View style={[styles.quickIcon, { backgroundColor: palette.bg }]}>
          <Ionicons name={icon} size={19} color={palette.fg} />
        </View>
        <Ionicons name="arrow-forward" size={15} color={colors.borderStrong} />
      </View>
      <Text style={styles.quickTitle}>{title}</Text>
      <Text style={styles.quickSub} numberOfLines={2}>
        {subtitle}
      </Text>
    </Card>
  );
}

const makeStyles = defineStyles((c) => ({
  hero: {
    borderRadius: radius.xl,
    padding: 20,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    shadowColor: c.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 7,
  },
  heroOrbOne: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.075)', top: -66, right: -42 },
  heroOrbTwo: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.05)', bottom: -58, right: 72 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.accentLight, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full },
  heroTitle: { color: c.white, fontSize: 23.5, fontWeight: '800', marginTop: 12, letterSpacing: -0.45, lineHeight: 29 },
  heroSub: { color: 'rgba(255,255,255,0.86)', fontSize: 13.5, lineHeight: 20, marginTop: 6 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 16 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.white, paddingHorizontal: 13, paddingVertical: 10, borderRadius: radius.full, gap: 6 },
  heroBtnGlass: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  heroBtnText: { color: c.primaryDeep, fontSize: 12.5, fontWeight: '800' },
  callBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
  consultIcon: { width: 36, height: 36, borderRadius: radius.sm + 2, backgroundColor: c.infoLight, alignItems: 'center', justifyContent: 'center' },
  emptyOrders: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 18, backgroundColor: c.cardTint, borderStyle: 'dashed' },
  emptyOrdersIcon: { width: 50, height: 50, borderRadius: 18, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyOrdersTitle: { fontSize: 15, fontWeight: '800', color: c.text },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  quickCard: { width: '48.2%', padding: 14, marginBottom: 11 },
  quickTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  quickIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '800', color: c.text, letterSpacing: -0.1 },
  quickSub: { fontSize: 11.5, color: c.muted, lineHeight: 16, marginTop: 3 },
}));
