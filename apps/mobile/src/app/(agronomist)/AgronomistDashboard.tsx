import React from 'react';
import {Linking, Pressable, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  AttendancePanel,
  Avatar,
  Badge,
  Button,
  Card,
  CommissionSummaryCard,
  EmptyState,
  ErrorState,
  ListRow,
  QueryCard,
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
  useAgronomistDashboard,
  useApiMutation,
  useOrders,
  useProfile,
  useRefresh,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';
import {
  ACTIVE_ORDER_STATUSES,
  formatCurrency,
  formatDate,
  toDateKey,
  type OrderStatus,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';

/** First name without honorifics, e.g. "Dr. Anil Kulkarni" → "Anil". */
function greetName(fullName: string): string {
  const cleaned = fullName.replace(/^(dr|mr|mrs|ms|shri|smt)\.?\s+/i, '').trim();
  return cleaned.split(/\s+/)[0] || fullName;
}

export default function AgronomistDashboard() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const dashboard = useAgronomistDashboard(profile.id);
  const d = dashboard.data;
  const pendingOrders = useOrders({ agronomistId: profile.id, statuses: [...ACTIVE_ORDER_STATUSES] as OrderStatus[] });
  const generate = useApiMutation(() => getApi().visits.generateVisitTimetableByAgronomistId(profile.id, 14), {
    onSuccess: (count) => toast(count > 0 ? `${count} new visits scheduled — 1 village per day` : 'Your 14-day timetable is already up to date', 'success'),
  });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title={`Namaste, ${greetName(profile.full_name)}`} subtitle="Agronomist workspace" profileId={profile.id} />

      {dashboard.isLoading ? (
        <SkeletonList count={5} height={110} />
      ) : dashboard.isError || !d ? (
        <ErrorState message={dashboard.error?.message} onRetry={() => void dashboard.refetch()} />
      ) : (
        <>
          {d.villages.length === 0 ? (
            <Card tone="warning" style={{ marginBottom: spacing.md }}>
              <Text style={typography.small}>
                <Text style={{ fontWeight: '800' }}>No villages assigned yet. </Text>
                Your account is active. The branch admin will assign up to 6 villages shortly; your timetable, farmers and queries will appear here once assigned.
              </Text>
            </Card>
          ) : null}
          <LinearGradient colors={[colors.heroStart, colors.heroMid, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <Text style={styles.heroLabel}>TODAY · {formatDate(toDateKey()).toUpperCase()}</Text>
            <Text style={styles.heroTitle}>
              {d.today_schedule ? `${d.today_schedule.village?.name} village visit` : 'No village visit planned today'}
            </Text>
            <Text style={styles.heroSub}>
              {d.today_schedule
                ? `${d.today_schedule.village?.taluka}, ${d.today_schedule.village?.district} · 1 village per day across your ${d.villages.length} villages`
                : 'Use the Visits tab to generate your next 14-day timetable.'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
              {d.today_schedule ? (
                <Pressable
                  style={({ pressed }) => [styles.heroBtn, pressed && { opacity: 0.88 }]}
                  onPress={() => router.push((d.today_schedule?.status === 'completed' ? '/AgronomistVisits' : `/VisitDetails?id=${d.today_schedule?.id}`) as Href)}
                >
                  <Ionicons name="document-text-outline" size={15} color={colors.primaryDeep} />
                  <Text style={styles.heroBtnText}>{d.today_schedule.status === 'completed' ? 'View visits' : 'Complete visit & report'}</Text>
                </Pressable>
              ) : (
                <Pressable style={({ pressed }) => [styles.heroBtn, pressed && { opacity: 0.88 }]} onPress={() => router.push('/AgronomistVisits' as Href)}>
                  <Ionicons name="calendar-outline" size={15} color={colors.primaryDeep} />
                  <Text style={styles.heroBtnText}>Open timetable</Text>
                </Pressable>
              )}
              <Pressable style={({ pressed }) => [styles.heroBtn, { backgroundColor: 'rgba(255,255,255,0.16)' }, pressed && { opacity: 0.88 }]} onPress={() => router.push('/AgronomistQueries' as Href)}>
                <Ionicons name="help-buoy-outline" size={15} color={colors.white} />
                <Text style={[styles.heroBtnText, { color: colors.white }]}>{d.open_queries} open queries</Text>
              </Pressable>
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard label="My villages" value={d.villages.length} icon="location-outline" tone="green" hint="Maximum 6 per agronomist" />
            <StatCard label="Farmers covered" value={d.total_farmers} icon="people-outline" tone="blue" hint="Across your villages" onPress={() => router.push('/AgronomistFarmers' as Href)} />
            <StatCard label="Total orders" value={d.total_orders} icon="receipt-outline" tone="purple" hint={`${d.orders_pending} pending right now`} onPress={() => router.push('/Orders' as Href)} />
            <StatCard label="Visits done" value={`${d.visits_completed}/${d.visits_completed + d.visits_planned}`} icon="navigate-outline" tone="amber" hint={`${d.visits_planned} planned ahead`} onPress={() => router.push('/AgronomistVisits' as Href)} />
          </StatGrid>

          <SectionTitle title="Today's attendance" icon="time-outline" />
          <AttendancePanel profileId={profile.id} attendance={d.today_attendance} />

          <SectionTitle
            title="Visit timetable"
            icon="navigate-outline"
            actionLabel="All visits"
            onAction={() => router.push('/AgronomistVisits' as Href)}
          />
          <Button
            title="Auto-generate next 14 days (1 village/day)"
            icon="calendar-outline"
            variant="secondary"
            size="sm"
            loading={generate.isPending}
            onPress={() => generate.mutate(undefined)}
            style={{ marginBottom: spacing.md }}
          />
          {d.today_schedule ? (
            <ScheduleCard schedule={d.today_schedule} onComplete={d.today_schedule.status !== 'completed' ? () => router.push(`/VisitDetails?id=${d.today_schedule?.id}` as Href) : undefined} />
          ) : (
            <Card tone="flat">
              <Text style={typography.small}>No visit is scheduled for today. Generate the timetable to rotate through every assigned village, one per day.</Text>
            </Card>
          )}

          <SectionTitle title="Commission (this year)" icon="cash-outline" actionLabel="Details" onAction={() => router.push('/Commissions' as Href)} />
          <CommissionSummaryCard summary={d.commission} title="Commission earned" />

          <SectionTitle title="My villages & Channel Partners" icon="business-outline" />
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {d.villages.length === 0 ? (
              <Text style={[typography.small, { paddingVertical: 12 }]}>No villages assigned yet. Contact the admin.</Text>
            ) : (
              d.villages.map((v, i) => (
                <ListRow
                  key={v.id}
                  icon="location-outline"
                  title={v.name}
                  subtitle={`${v.taluka}, ${v.district} · ${v.farmers} farmer${v.farmers === 1 ? '' : 's'}${v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ' · no Channel Partner'}`}
                  right={v.channel_partner ? (
                    <Pressable onPress={() => void Linking.openURL(`tel:+91${v.channel_partner?.phone}`)} style={styles.callBtn} accessibilityLabel={`Call ${v.channel_partner.full_name}`}>
                      <Ionicons name="call" size={15} color={colors.primary} />
                    </Pressable>
                  ) : undefined}
                  last={i === d.villages.length - 1}
                  showChevron={false}
                />
              ))
            )}
          </Card>

          <SectionTitle title="Channel partner summary" icon="people-outline" />
          {d.channel_partners.length === 0 ? (
            <Card tone="flat">
              <Text style={typography.small}>No Channel Partners mapped to your villages yet.</Text>
            </Card>
          ) : (
            d.channel_partners.map((cp) => (
              <Card key={cp.profile.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <Avatar name={cp.profile.full_name} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{cp.profile.full_name}</Text>
                    <Text style={typography.small}>+91 {cp.profile.phone}</Text>
                  </View>
                  <Badge label={`${cp.orders} orders`} tone="info" size="sm" />
                </View>
                <Text style={[typography.small, { marginTop: 8 }]}>
                  <Text style={{ fontWeight: '700' }}>{cp.farmers} farmers</Text> across {cp.villages.join(', ')}
                </Text>
              </Card>
            ))
          )}

          <SectionTitle title="Orders needing attention" icon="cart-outline" actionLabel="All orders" onAction={() => router.push('/Orders' as Href)} />
          <Card style={{ marginBottom: spacing.md }}>
            <Text style={typography.small}>
              {pendingOrders.isLoading ? 'Loading orders…' : `${(pendingOrders.data ?? []).length} active order${(pendingOrders.data ?? []).length === 1 ? '' : 's'} in your villages · ${formatCurrency((pendingOrders.data ?? []).reduce((s, o) => s + o.total, 0))} value`}
            </Text>
            <Button title="View orders in my villages" icon="receipt-outline" variant="secondary" size="sm" onPress={() => router.push('/Orders' as Href)} style={{ marginTop: 10 }} />
          </Card>

          <SectionTitle title={`Recent farmer queries (${d.open_queries} open)`} icon="help-buoy-outline" actionLabel="Inbox" onAction={() => router.push('/AgronomistQueries' as Href)} />
          {d.recent_queries.length === 0 ? (
            <EmptyState icon="help-buoy-outline" title="No queries yet" message="When farmers in your villages ask questions they will show up here." compact />
          ) : (
            d.recent_queries.slice(0, 4).map((q) => <QueryCard key={q.id} query={q} showFarmer onPress={() => router.push('/AgronomistQueries' as Href)} />)
          )}
        </>
      )}
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  hero: { borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg, shadowColor: c.shadow, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  heroTitle: { color: c.white, fontSize: 21, fontWeight: '800', marginTop: 6, letterSpacing: -0.3 },
  heroSub: { color: 'rgba(255,255,255,0.84)', fontSize: 13, lineHeight: 19, marginTop: 5 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.white, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.full, gap: 5 },
  heroBtnText: { color: c.primaryDeep, fontSize: 12.5, fontWeight: '800' },
  callBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
}));
