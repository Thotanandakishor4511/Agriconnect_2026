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
  useDebounced,
  useFarmers,
  useProfile,
  useRefresh,
  useVillages,
  useThemeStyles,
  defineStyles
} from '@/ui';

type Filter = 'all' | 'idle' | 'never' | 'active';

export default function ChannelPartnerFarmersScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const debounced = useDebounced(search, 300);
  const farmers = useFarmers({ channelPartnerId: profile.id, search: debounced });
  const villages = useVillages();
  const noVillages = villages.isSuccess && !(villages.data ?? []).some((v) => v.assigned_channel_partner_id === profile.id);

  const all = farmers.data ?? [];
  const list = useMemo(() => {
    return all.filter((f) => {
      if (filter === 'idle') return f.is_active && f.profile.is_active && !f.ordered_this_season;
      if (filter === 'never') return f.total_orders === 0;
      if (filter === 'active') return f.ordered_this_season;
      return true;
    });
  }, [all, filter]);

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
      <TopBar
        title="My farmers"
        subtitle={`${all.length} farmer${all.length === 1 ? '' : 's'} in your villages`}
        profileId={profile.id}
        showCart={false}
      />
      <SearchBar value={search} onChange={setSearch} placeholder="Search name, phone, village…" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 12, gap: 8 }}>
        <Chip label={`All (${counts.all})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`Idle this season (${counts.idle})`} selected={filter === 'idle'} onPress={() => setFilter('idle')} />
        <Chip label={`Never purchased (${counts.never})`} selected={filter === 'never'} onPress={() => setFilter('never')} />
        <Chip label={`Active buyers (${counts.active})`} selected={filter === 'active'} onPress={() => setFilter('active')} />
      </ScrollView>

      {noVillages ? (
        <Banner
          tone="warning"
          title="No villages assigned yet"
          message="Your account is active. The branch admin will assign villages to you shortly; mapped farmers will appear here once assigned."
        />
      ) : null}

      {!noVillages ? (
        <View style={styles.addRow}>
          <Text
            onPress={() => router.push('/RegisterFarmer' as Href)}
            style={styles.addBtn}
          >
            + Register new farmer
          </Text>
        </View>
      ) : null}

      {farmers.isLoading || villages.isLoading ? (
        <SkeletonList count={5} height={130} />
      ) : villages.isError ? (
        <ErrorState message={villages.error?.message} onRetry={() => void villages.refetch()} />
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
          title={search ? 'No farmers match your search' : 'No farmers in this view'}
          message={search ? 'Try a different name, mobile number or village.' : 'Register a farmer from your village to get started.'}
          actionLabel={search ? 'Clear search' : 'Register new farmer'}
          onAction={() => (search ? setSearch('') : router.push('/RegisterFarmer' as Href))}
        />
      ) : (
        list.map((f) => <FarmerListCard key={f.id} farmer={f} onPress={() => router.push(`/FarmerDetails?id=${f.id}` as Href)} />)
      )}
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  addRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 12 },
  addBtn: { fontSize: 13.5, fontWeight: '800', color: c.primary },
}));
