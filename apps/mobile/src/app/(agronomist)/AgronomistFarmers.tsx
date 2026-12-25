import type { ColorTokens } from '@agriconnect/shared';
import React, { useMemo, useState } from 'react';
import {ScrollView, Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  Banner,
  Chip,
  EmptyState,
  ErrorState,
  FarmerListCard,
  Screen,
  SearchBar,
  SkeletonList,
  TopBar,
  colors,
  typography,
  useAgronomistDashboard,
  useDebounced,
  useFarmers,
  useProfile,
  useRefresh,
  useThemeStyles,
  defineStyles
} from '@/ui';

type Filter = 'all' | 'idle' | 'never' | 'active';

export default function AgronomistFarmersScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [cpFilter, setCpFilter] = useState<string>('');
  const debounced = useDebounced(search, 300);
  const farmers = useFarmers({ agronomistId: profile.id, search: debounced });
  const dashboard = useAgronomistDashboard(profile.id);
  const noVillages = dashboard.isSuccess && (dashboard.data?.villages.length ?? 0) === 0;

  const all = farmers.data ?? [];
  const cps = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of all) if (f.channel_partner) map.set(f.channel_partner.id, f.channel_partner.full_name);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [all]);

  const list = useMemo(
    () =>
      all.filter((f) => {
        if (cpFilter && f.channel_partner?.id !== cpFilter) return false;
        if (filter === 'idle') return f.is_active && f.profile.is_active && !f.ordered_this_season;
        if (filter === 'never') return f.total_orders === 0;
        if (filter === 'active') return f.ordered_this_season;
        return true;
      }),
    [all, filter, cpFilter],
  );

  const counts = useMemo(
    () => ({
      all: all.length,
      idle: all.filter((f) => f.is_active && f.profile.is_active && !f.ordered_this_season).length,
      never: all.filter((f) => f.total_orders === 0).length,
      active: all.filter((f) => f.ordered_this_season).length,
    }),
    [all],
  );

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Farmers in my villages" subtitle={`${all.length} farmer${all.length === 1 ? '' : 's'} · monitor Channel Partner performance & farmer activity`} profileId={profile.id} showCart={false} />
      <SearchBar value={search} onChange={setSearch} placeholder="Search name, phone, village…" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 10, gap: 8 }}>
        <Chip label={`All (${counts.all})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`Active buyers (${counts.active})`} selected={filter === 'active'} onPress={() => setFilter('active')} />
        <Chip label={`Idle this season (${counts.idle})`} selected={filter === 'idle'} onPress={() => setFilter('idle')} />
        <Chip label={`Never purchased (${counts.never})`} selected={filter === 'never'} onPress={() => setFilter('never')} />
      </ScrollView>

      {cps.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10, gap: 8 }}>
          <Chip label="All Channel Partners" icon="people-outline" selected={!cpFilter} onPress={() => setCpFilter('')} />
          {cps.map((cp) => (
            <Chip key={cp.id} label={cp.name} icon="person-outline" selected={cpFilter === cp.id} onPress={() => setCpFilter(cpFilter === cp.id ? '' : cp.id)} />
          ))}
        </ScrollView>
      ) : null}

      {noVillages ? (
        <Banner
          tone="warning"
          title="No villages assigned yet"
          message="Your account is active. The branch admin will assign villages to you shortly; mapped farmers will appear here once assigned."
        />
      ) : null}

      {!noVillages ? (
        <View style={styles.addRow}>
          <Text onPress={() => router.push('/RegisterFarmer' as Href)} style={styles.addBtn}>
            + Register new farmer
          </Text>
        </View>
      ) : null}

      {dashboard.data && !noVillages ? (
        <View style={styles.strip}>
          <Text style={typography.small}>
            {dashboard.data.villages.length} villages · {dashboard.data.channel_partners.length} Channel Partner{dashboard.data.channel_partners.length === 1 ? '' : 's'} · {dashboard.data.total_orders} orders
          </Text>
        </View>
      ) : null}

      {farmers.isLoading || dashboard.isLoading ? (
        <SkeletonList count={5} height={130} />
      ) : dashboard.isError ? (
        <ErrorState message={dashboard.error?.message} onRetry={() => void dashboard.refetch()} />
      ) : noVillages ? (
        <EmptyState
          icon="location-outline"
          title="No villages assigned yet"
          message="Your account is active. The branch admin will assign villages to you shortly; once assigned, mapped farmers and registrations will appear here."
        />
      ) : farmers.isError ? (
        <ErrorState message={farmers.error?.message} onRetry={() => void farmers.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={search || filter !== 'all' || cpFilter ? 'No farmers in this view' : 'No farmers in your villages yet'}
          message="Farmers are mapped automatically when they register in a village you cover. You can also register them yourself."
          actionLabel={search || filter !== 'all' || cpFilter ? 'Clear filters' : 'Register new farmer'}
          onAction={() => {
            if (search || filter !== 'all' || cpFilter) {
              setSearch('');
              setFilter('all');
              setCpFilter('');
            } else {
              router.push('/RegisterFarmer' as Href);
            }
          }}
        />
      ) : (
        list.map((f) => <FarmerListCard key={f.id} farmer={f} onPress={() => router.push(`/FarmerDetails?id=${f.id}` as Href)} />)
      )}
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  addRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8 },
  addBtn: { fontSize: 13.5, fontWeight: '800', color: c.primary },
  strip: { backgroundColor: c.stripBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12 },
}));
