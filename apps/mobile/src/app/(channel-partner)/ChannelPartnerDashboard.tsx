import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  formatCurrency,
  formatDate,
  toDateKey,
  type ColorTokens
} from '@agriconnect/shared';
import {
  AttendancePanel,
  Avatar,
  Badge,
  Banner,
  Card,
  CommissionSummaryCard,
  ErrorState,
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
  useChannelPartnerDashboard,
  useProfile,
  useRefresh,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function ChannelPartnerDashboard() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const dashboard = useChannelPartnerDashboard(profile.id);
  const d = dashboard.data;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title={`Hello, ${profile.full_name.split(' ')[0]}`} subtitle={d ? `Channel Partner · ${d.current_season.label}` : 'Channel Partner dashboard'} profileId={profile.id} />

      {dashboard.isLoading ? (
        <SkeletonList count={5} height={110} />
      ) : dashboard.isError || !d ? (
        <ErrorState message={dashboard.error?.message} onRetry={() => void dashboard.refetch()} />
      ) : (
        <>
          {d.village_wise.length === 0 ? (
            <Banner
              tone="warning"
              title="No villages assigned yet"
              message="Your account is active. The branch admin will assign villages to you shortly; your farmers, orders and sales will appear here once assigned."
            />
          ) : null}
          <LinearGradient colors={[colors.heroStart, colors.heroMid, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <Text style={styles.heroLabel}>THIS SEASON · {d.current_season.label.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6 }}>
              <View>
                <Text style={styles.heroValue}>{formatCurrency(d.village_wise.reduce((s, v) => s + v.sales, 0))}</Text>
                <Text style={styles.heroSub}>Sales across {d.village_wise.length} villages</Text>
              </View>
              <Pressable onPress={() => router.push('/Commissions' as Href)} style={({ pressed }) => [styles.heroBtn, pressed && { opacity: 0.88 }]}>
                <Ionicons name="cash-outline" size={15} color={colors.primaryDeep} />
                <Text style={{ color: colors.primaryDeep, fontWeight: '800', fontSize: 12.5, marginLeft: 5 }}>Commissions</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <View style={styles.heroMini}>
                <Text style={styles.heroMiniValue}>{d.orders_placed}</Text>
                <Text style={styles.heroMiniLabel}>Orders</Text>
              </View>
              <View style={styles.heroMini}>
                <Text style={styles.heroMiniValue}>{d.orders_delivered}</Text>
                <Text style={styles.heroMiniLabel}>Delivered</Text>
              </View>
              <View style={styles.heroMini}>
                <Text style={styles.heroMiniValue}>{d.orders_pending}</Text>
                <Text style={styles.heroMiniLabel}>Pending</Text>
              </View>
            </View>
          </LinearGradient>

          <StatGrid>
            <StatCard label="Total farmers" value={d.total_farmers} icon="people-outline" tone="green" hint="Mapped to your villages" onPress={() => router.push('/ChannelPartnerFarmers' as Href)} />
            <StatCard label="Active farmers" value={d.active_farmers} icon="checkmark-done-outline" tone="blue" hint="Ordered this season" />
            <StatCard label="Idle farmers" value={d.idle_farmers.length} icon="alert-circle-outline" tone="amber" hint="Need follow-up" onPress={() => router.push('/ChannelPartnerFarmers' as Href)} />
            <StatCard label="Inactive accounts" value={d.inactive_farmers} icon="person-remove-outline" tone="neutral" hint="Deactivated by admin or Channel Partner" />
          </StatGrid>

          <SectionTitle title="Today's attendance" icon="time-outline" />
          <AttendancePanel profileId={profile.id} attendance={d.today_attendance} />

          {d.today_visits.length > 0 ? (
            <>
              <SectionTitle title="Today's visits" icon="navigate-outline" />
              {d.today_visits.map((v) => (
                <ScheduleCard key={v.id} schedule={v} />
              ))}
            </>
          ) : null}

          <SectionTitle title={`Idle farmers (${d.idle_farmers.length})`} icon="alert-circle-outline" actionLabel="All farmers" onAction={() => router.push('/ChannelPartnerFarmers' as Href)} />
          {d.idle_farmers.length === 0 ? (
            <Card tone="primary">
              <Text style={[typography.small, { color: colors.primaryDark }]}>Every mapped farmer has ordered this season. Great going!</Text>
            </Card>
          ) : (
            d.idle_farmers.map((f) => (
              <Card key={f.farmer_id} style={{ marginBottom: spacing.md }} onPress={() => router.push(`/FarmerDetails?id=${f.farmer_id}` as Href)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar name={f.farmer_name} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                      {f.farmer_name}
                    </Text>
                    <Text style={typography.small} numberOfLines={1}>
                      {f.village_name} · +91 {f.phone}
                    </Text>
                  </View>
                  <Pressable onPress={() => void Linking.openURL(`tel:+91${f.phone}`)} style={styles.callBtn} accessibilityLabel={`Call ${f.farmer_name}`}>
                    <Ionicons name="call" size={17} color={colors.primary} />
                  </Pressable>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <Badge label={f.reason === 'never_purchased' ? 'Never purchased' : 'No orders this season'} tone={f.reason === 'never_purchased' ? 'danger' : 'warning'} size="sm" />
                  <Text style={typography.small}>
                    {f.total_orders > 0 ? `${f.total_orders} lifetime order${f.total_orders === 1 ? '' : 's'}` : '0 orders'}
                    {f.last_order_at ? ` · last ${formatDate(f.last_order_at, false)}` : ''}
                    {f.days_since_last_order !== null ? ` (${f.days_since_last_order}d ago)` : ''}
                  </Text>
                </View>
              </Card>
            ))
          )}

          <SectionTitle title="Village-wise performance" icon="location-outline" />
          <Card style={{ paddingVertical: 6 }}>
            {d.village_wise.length === 0 ? (
              <Text style={[typography.small, { paddingVertical: 10 }]}>No villages are assigned to you yet.</Text>
            ) : (
              d.village_wise.map((v, idx) => (
                <View key={v.village_id} style={[styles.villageRow, idx === d.village_wise.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }}>{v.village_name}</Text>
                    <Text style={typography.small}>{v.farmers} farmer{v.farmers === 1 ? '' : 's'} · {v.orders} order{v.orders === 1 ? '' : 's'}</Text>
                  </View>
                  <Text style={{ fontSize: 14.5, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(v.sales)}</Text>
                </View>
              ))
            )}
          </Card>

          <SectionTitle title="Crop-wise farmers" icon="leaf-outline" />
          <Card>
            {d.crop_wise.length === 0 ? (
              <Text style={typography.small}>No crop data recorded for your farmers yet.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {d.crop_wise.map((c) => (
                  <View key={c.crop} style={styles.cropPill}>
                    <Ionicons name="leaf" size={13} color={colors.primary} />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text, marginLeft: 5 }}>{c.crop}</Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted, marginLeft: 5 }}>{c.farmers}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <SectionTitle title="Monthly orders & sales" icon="bar-chart-outline" />
          <Card>
            <MonthBars points={d.month_wise} />
          </Card>

          <SectionTitle title="Commission snapshot" actionLabel="Details" onAction={() => router.push('/Commissions' as Href)} icon="cash-outline" />
          <CommissionSummaryCard summary={d.commission} title="Commission earned (this year)" />

          <SectionTitle title="Today" icon="sunny-outline" />
          <Card tone="flat">
            <Text style={typography.small}>
              {formatDate(toDateKey())} · Season {d.current_season.label} · {d.unread_notifications} unread notification{d.unread_notifications === 1 ? '' : 's'}
            </Text>
          </Card>
        </>
      )}
    </Screen>
  );
}

function compactRupees(value: number): string {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${Math.round(value / 1000)}k`;
  return `₹${value}`;
}

function MonthBars({ points }: { points: { month: string; orders: number; sales: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.sales));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 4 }}>
        {points.map((p) => (
          <View key={p.month} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 9.5, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 }} numberOfLines={1} adjustsFontSizeToFit>
              {p.sales > 0 ? compactRupees(p.sales) : ''}
            </Text>
            <View style={{ width: '100%', height: Math.max(4, Math.round((p.sales / max) * 86)), backgroundColor: p.sales > 0 ? colors.primary : colors.border, borderRadius: 6 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
        {points.map((p) => (
          <View key={p.month} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 10.5, color: colors.muted, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit>{p.month}</Text>
            <Text style={{ fontSize: 10, color: colors.muted }} numberOfLines={1}>{p.orders} ord</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = defineStyles((c) => ({
  hero: { borderRadius: radius.xl, padding: spacing.xl, marginBottom: spacing.lg, shadowColor: c.shadow, shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  heroValue: { color: c.white, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  heroSub: { color: 'rgba(255,255,255,0.82)', fontSize: 12.5, marginTop: 2 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.white, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.full },
  heroMini: { flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.md, paddingVertical: 8, alignItems: 'center' },
  heroMiniValue: { color: c.white, fontSize: 18, fontWeight: '800' },
  heroMiniLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '600', marginTop: 1 },
  callBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
  villageRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  cropPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.primaryLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full },
}));
