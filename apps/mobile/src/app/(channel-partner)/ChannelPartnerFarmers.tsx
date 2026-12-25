import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  Banner,
  Chip,
  FilterChipRow,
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

  const isReady = !farmers.isLoading && !villages.isLoading && !villages.isError && !noVillages && !farmers.isError;

  return (
    <Screen scroll={false}>
      <FlatList
        data={isReady ? list : []}
        keyExtractor={(f) => f.id}
        renderItem={({ item }) => <FarmerListCard farmer={item} onPress={() => router.push(`/FarmerDetails?id=${item.id}` as Href)} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <>
            <TopBar
              title="My farmers"
              subtitle={`${all.length} farmer${all.length === 1 ? '' : 's'} in your villages`}
              profileId={profile.id}
              showCart={false}
            />
            <SearchBar value={search} onChange={setSearch} placeholder="Search name, phone, village…" />
            <FilterChipRow>
              <Chip label={`All (${counts.all})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
              <Chip label={`Idle this season (${counts.idle})`} selected={filter === 'idle'} onPress={() => setFilter('idle')} />
              <Chip label={`Never purchased (${counts.never})`} selected={filter === 'never'} onPress={() => setFilter('never')} />
              <Chip label={`Active buyers (${counts.active})`} selected={filter === 'active'} onPress={() => setFilter('active')} />
            </FilterChipRow>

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
          </>
        }
        ListEmptyComponent={
          farmers.isLoading || villages.isLoading ? (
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
          ) : (
            <EmptyState
              icon="people-outline"
              title={search ? 'No farmers match your search' : 'No farmers in this view'}
              message={search ? 'Try a different name, mobile number or village.' : 'Register a farmer from your village to get started.'}
              actionLabel={search ? 'Clear search' : 'Register new farmer'}
              onAction={() => (search ? setSearch('') : router.push('/RegisterFarmer' as Href))}
            />
          )
        }
      />
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  addRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 12 },
  addBtn: { fontSize: 13.5, fontWeight: '800', color: c.primary },
}));
